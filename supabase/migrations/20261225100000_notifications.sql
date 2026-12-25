-- Notifications on the phone, for what happens while the app is closed.
--
-- The database sends them itself, through Expo, which passes them on to Apple and Google. They say
-- who and where, and never what a message says, because they are shown on a locked screen.
--
-- Nothing here may get in the way of what caused it: a message is sent whether or not a
-- notification about it can be. The app shows the same news when it opens.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- Phones --------------------------------------------------------------------------------------

-- A phone belongs to a log-in and not only to a person. Logging out, changing a forgotten password
-- and deleting the account all end the log-in, and with it the notifications on that phone.
create table private.phones (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  person_id uuid not null references public.profiles (id) on delete cascade,
  -- The address Expo gave this phone.
  token text not null unique check (token ~ '^Expo(nent)?PushToken\[[^][]{1,200}\]$')
);
create index on private.phones (person_id);

create function public.register_phone(p_token text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  my_session uuid := (
    select s.id from auth.sessions s
    where s.id = (auth.jwt() ->> 'session_id')::uuid and s.user_id = me
  );
begin
  if my_session is null then
    raise exception 'signed_out';
  end if;
  -- Someone else may have used this phone before.
  delete from private.phones p where p.token = p_token and p.session_id <> my_session;
  insert into private.phones (session_id, person_id, token) values (my_session, me, p_token)
  on conflict (session_id) do update set token = excluded.token;
end;
$$;

grant execute on function public.register_phone(text) to authenticated;

-- Sending --------------------------------------------------------------------------------------

-- One row. The database tests point it somewhere else, so they never reach Expo.
create table private.push_service (
  only_row boolean primary key default true check (only_row),
  address text not null
);
insert into private.push_service (address) values ('https://exp.host/--/api/v2/push');

-- What was asked of Expo and not looked at yet. `items` is in the order of the answer.
create table private.push_requests (
  id bigint primary key,
  kind text not null check (kind in ('send', 'receipts')),
  items jsonb not null,
  created_at timestamptz not null default now()
);

-- Accepted by Expo. Whether Apple or Google took it is known a little later.
create table private.push_tickets (
  id text primary key,
  token text not null,
  created_at timestamptz not null default now()
);

create function private.ask_expo(p_path text, p_body jsonb)
returns bigint
language sql
set search_path = ''
as $$
  select net.http_post(
    url := s.address || p_path, body := p_body, timeout_milliseconds := 15000
  )
  from private.push_service s
$$;

create function private.push(p_people uuid[], p_notification jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  batch jsonb;
begin
  for batch in
    select jsonb_agg(
      jsonb_build_object('to', p.token, 'sound', 'default', 'priority', 'high') || p_notification
    )
    from (
      select h.token, (row_number() over (order by h.token) - 1) / 100 as part
      from private.phones h
      where h.person_id = any (p_people)
    ) p
    -- Expo takes 100 at a time.
    group by p.part
  loop
    insert into private.push_requests (id, kind, items)
    values (private.ask_expo('/send', batch), 'send', batch);
  end loop;
exception when others then
  raise warning 'A notification could not be sent: %', sqlerrm;
end;
$$;

-- What they say -------------------------------------------------------------------------------

create function private.name_of(p_person_id uuid)
returns text
language sql stable
set search_path = ''
as $$
  select p.name from public.profiles p where p.id = p_person_id
$$;

create function private.push_about_match()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  other uuid := case when new.unseen_by = new.person_a then new.person_b else new.person_a end;
  project_title text := (select p.title from public.projects p where p.id = new.project_id);
begin
  perform private.push(array[new.unseen_by], jsonb_build_object(
    'title', 'You matched with ' || private.name_of(other),
    'body', case when project_title is null
      then 'You are both looking for something to build.'
      else 'You matched on ' || project_title || '.' end,
    'channelId', 'matches',
    'data', jsonb_build_object('url', '/matches')
  ));
  return null;
end;
$$;

create function private.push_about_invite()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  project_title text := (select p.title from public.projects p where p.id = new.project_id);
begin
  if new.status = 'pending' then
    perform private.push(array[new.to_id], jsonb_build_object(
      'title', private.name_of(new.from_id) || ' invited you to ' || project_title,
      'body', 'Your role would be ' || (
        select s.label
        from public.project_roles r
        join public.skills s on s.id = r.skill_id
        where r.id = new.role_id
      ) || '.',
      'channelId', 'invites',
      'data', jsonb_build_object('url', '/matches')
    ));
  elsif new.status = 'accepted' then
    perform private.push(array[new.from_id], jsonb_build_object(
      'title', private.name_of(new.to_id) || ' joined ' || project_title,
      'body', 'Say hello in the team chat.',
      'channelId', 'invites',
      'data', jsonb_build_object('url', (
        select '/chat/' || c.id from public.chats c where c.project_id = new.project_id
      ))
    ));
  end if;
  return null;
end;
$$;

-- Several messages in a row are one notification. After two minutes, or once they have been read,
-- the next message is news again.
create function private.push_about_message()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  sender text := private.name_of(new.sender_id);
  project_title text := (
    select p.title
    from public.chats c
    join public.projects p on p.id = c.project_id
    where c.id = new.chat_id
  );
begin
  perform private.push(
    array(
      select person
      from private.chat_people(new.chat_id) as person
      where person <> new.sender_id
        and not private.is_blocked(person, new.sender_id)
        and not exists (
          select
          from private.readable_messages(person, new.chat_id) m
          left join public.chat_reads r on r.chat_id = m.chat_id and r.person_id = person
          where m.id <> new.id
            and m.sender_id <> person
            and m.created_at > now() - interval '2 minutes'
            and m.created_at > coalesce(r.read_at, '-infinity')
        )
    ),
    jsonb_build_object(
      'title', coalesce(project_title, sender),
      'body', case when project_title is null
        then 'Sent you a message.' else sender || ' sent a message.' end,
      'channelId', 'messages',
      -- A newer one takes the place of an older one about the same chat.
      'tag', new.chat_id,
      'collapseId', new.chat_id,
      'data', jsonb_build_object('url', '/chat/' || new.chat_id)
    )
  );
  return null;
end;
$$;

create trigger push_about_match
  after insert on public.matches
  for each row when (new.unseen_by is not null) execute function private.push_about_match();
create trigger push_about_new_invite
  after insert on public.invites
  for each row execute function private.push_about_invite();
create trigger push_about_accepted_invite
  after update of status on public.invites
  for each row when (old.status = 'pending' and new.status = 'accepted')
  execute function private.push_about_invite();
create trigger push_about_message
  after insert on public.messages
  for each row execute function private.push_about_message();

-- Afterwards ----------------------------------------------------------------------------------

-- Expo asks to stop sending to phones that no longer have the app. It says so right away, or in a
-- receipt that is ready about 15 minutes later.
create function private.check_pushes()
returns void
language plpgsql
set search_path = ''
as $$
declare
  request record;
  answer jsonb;
begin
  for request in
    select q.id, q.kind, q.items, r.status_code, r.content
    from private.push_requests q
    join net._http_response r on r.id = q.id
    for update of q skip locked
  loop
    delete from private.push_requests q where q.id = request.id;
    continue when request.status_code is distinct from 200
      or not coalesce(pg_input_is_valid(request.content, 'jsonb'), false);
    answer := request.content::jsonb -> 'data';

    if request.kind = 'send' and jsonb_typeof(answer) = 'array' then
      insert into private.push_tickets (id, token)
      select ticket.value ->> 'id', request.items -> (ticket.place::int - 1) ->> 'to'
      from jsonb_array_elements(answer) with ordinality ticket (value, place)
      where ticket.value ->> 'status' = 'ok'
        and ticket.value ->> 'id' is not null
        and request.items -> (ticket.place::int - 1) ->> 'to' is not null
      on conflict do nothing;

      delete from private.phones p
      using jsonb_array_elements(answer) with ordinality ticket (value, place)
      where ticket.value -> 'details' ->> 'error' = 'DeviceNotRegistered'
        and p.token = request.items -> (ticket.place::int - 1) ->> 'to';
    elsif request.kind = 'receipts' and jsonb_typeof(answer) = 'object' then
      delete from private.phones p
      using jsonb_array_elements(request.items) item
      where answer -> (item ->> 'id') -> 'details' ->> 'error' = 'DeviceNotRegistered'
        and p.token = item ->> 'token';
    end if;
  end loop;

  with due as (
    delete from private.push_tickets t
    where t.id in (
      select id from private.push_tickets
      where created_at < now() - interval '15 minutes'
      order by created_at
      limit 1000
    )
    returning t.id, t.token
  ), asked as (
    select jsonb_agg(jsonb_build_object('id', d.id, 'token', d.token)) as items, jsonb_agg(d.id) as ids
    from due d
    having count(*) > 0
  )
  insert into private.push_requests (id, kind, items)
  select
    private.ask_expo('/getReceipts', jsonb_build_object('ids', a.ids)), 'receipts', a.items
  from asked a;

  -- Without an answer by now, there will not be one.
  delete from private.push_requests q where q.created_at < now() - interval '1 day';
end;
$$;

select cron.schedule('check-pushes', '*/15 * * * *', 'select private.check_pushes()');
