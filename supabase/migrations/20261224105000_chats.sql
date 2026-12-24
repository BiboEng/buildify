-- One-to-one chats between matches, and group chats for teams.

-- The chats someone can open right now. This is the only rule for getting into a chat: a match that
-- nobody ended, or being on the team. Leaving, unmatching and blocking all work by changing that.
create function private.chats_of(p_person_id uuid)
returns setof public.chats
language sql stable
set search_path = ''
as $$
  select c.*
  from public.matches m
  join public.chats c on c.match_id = m.id
  where p_person_id in (m.person_a, m.person_b) and m.ended_at is null
  union all
  select c.*
  from public.project_members m
  join public.chats c on c.project_id = m.project_id
  where m.person_id = p_person_id
$$;

create function private.check_chat(p_me uuid, p_chat_id uuid)
returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if not exists (select from private.chats_of(p_me) c where c.id = p_chat_id) then
    raise exception 'not_found';
  end if;
end;
$$;

-- Two people on the same team can have blocked each other. They both stay in the group chat, but
-- neither sees what the other writes there.
create function private.readable_messages(p_me uuid, p_chat_id uuid)
returns setof public.messages
language sql stable
set search_path = ''
as $$
  select m.*
  from public.messages m
  where m.chat_id = p_chat_id
    and m.sender_id not in (select h.id from private.hidden_people(p_me) h)
$$;

-- Everything up to now counts as read.
create function private.mark_read(p_person_id uuid, p_chat_id uuid, p_until timestamptz)
returns void
language sql
set search_path = ''
as $$
  insert into public.chat_reads as r (chat_id, person_id, read_at)
  values (p_chat_id, p_person_id, p_until)
  on conflict (chat_id, person_id) do update set read_at = greatest(r.read_at, excluded.read_at)
$$;

-- JSON ----------------------------------------------------------------------------------------

create function private.chat_json(p_me uuid, p_chat public.chats)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_chat.id,
    'lastMessage', case when last.id is not null then jsonb_build_object(
      'senderId', last.sender_id,
      'senderName', (select p.name from public.profiles p where p.id = last.sender_id),
      'body', last.body,
      'createdAt', private.iso(last.created_at)
    ) end,
    'unreadCount', (
      select count(*)
      from private.readable_messages(p_me, p_chat.id) m
      where m.sender_id <> p_me
        and m.created_at > coalesce(
          (
            select r.read_at from public.chat_reads r
            where r.chat_id = p_chat.id and r.person_id = p_me
          ),
          '-infinity'
        )
    ),
    'lastActivityAt', private.iso(coalesce(last.created_at, p_chat.created_at))
  ) || case
    when p_chat.project_id is not null then (
      select jsonb_build_object(
        'kind', 'team',
        'project', private.project_summary_json(p),
        'memberCount', (
          select count(*) from public.project_members m where m.project_id = p.id
        )
      )
      from public.projects p
      where p.id = p_chat.project_id
    )
    else (
      select jsonb_build_object(
        'kind', 'direct',
        'matchId', m.id,
        'matchedAt', private.iso(m.created_at),
        'person', private.person_json(
          case when m.person_a = p_me then m.person_b else m.person_a end
        ),
        'project', (
          select private.project_summary_json(p) from public.projects p where p.id = m.project_id
        )
      )
      from public.matches m
      where m.id = p_chat.match_id
    )
  end
  from (select) as one_row
  left join lateral (
    select m.*
    from private.readable_messages(p_me, p_chat.id) m
    order by m.created_at desc
    limit 1
  ) last on true
$$;

create function private.message_json(p_message public.messages)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_message.id,
    'chatId', p_message.chat_id,
    'sender', private.person_json(p_message.sender_id),
    'body', p_message.body,
    'createdAt', private.iso(p_message.created_at)
  )
$$;

-- What the app can call -------------------------------------------------------------------------

create function public.my_chats()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  return (
    select coalesce(jsonb_agg(chat.json order by chat.json ->> 'lastActivityAt' desc), '[]')
    from (select private.chat_json(me, c) as json from private.chats_of(me) c) chat
  );
end;
$$;

create function public.get_chat(p_chat_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  perform private.check_chat(me, p_chat_id);
  return (select private.chat_json(me, c) from public.chats c where c.id = p_chat_id);
end;
$$;

-- 30 messages at a time, newest first. `p_before` is the `nextCursor` of the page before.
create function public.chat_messages(p_chat_id uuid, p_before timestamptz default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  perform private.check_chat(me, p_chat_id);
  return (
    with page as (
      select
        m as message,
        m.created_at,
        row_number() over (order by m.created_at desc) as place
      from private.readable_messages(me, p_chat_id) m
      where m.created_at < coalesce(p_before, 'infinity')
      order by m.created_at desc
      -- One more than fits, to know whether there are older ones.
      limit 31
    )
    select jsonb_build_object(
      'messages', coalesce(
        jsonb_agg(private.message_json(p.message) order by p.place) filter (where p.place <= 30),
        '[]'
      ),
      'nextCursor', case when count(*) > 30
        then private.iso(min(p.created_at) filter (where p.place <= 30)) end
    )
    from page p
  );
end;
$$;

-- Sending the same id twice posts one message and answers the same both times.
create function public.send_message(p_id uuid, p_chat_id uuid, p_body text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  message public.messages;
begin
  -- One message at a time per chat, so each is later than the last and nobody misses one because it
  -- was saved after a newer message had already been read.
  perform from public.chats c where c.id = p_chat_id for no key update;
  perform private.check_chat(me, p_chat_id);

  select * into message from public.messages m where m.id = p_id;
  if found then
    if message.sender_id <> me or message.chat_id <> p_chat_id then
      raise exception 'invalid';
    end if;
    return private.message_json(message);
  end if;

  insert into public.messages (id, chat_id, sender_id, body, created_at)
  values (
    p_id,
    p_chat_id,
    me,
    p_body,
    greatest(
      date_trunc('milliseconds', clock_timestamp()),
      (
        select max(m.created_at) + interval '1 millisecond'
        from public.messages m
        where m.chat_id = p_chat_id
      )
    )
  )
  returning * into message;
  perform private.mark_read(me, p_chat_id, message.created_at);
  return private.message_json(message);
end;
$$;

create function public.mark_chat_read(p_chat_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  perform private.check_chat(me, p_chat_id);
  -- Up to the newest message there is, and not up to now: one may be on its way this very moment.
  perform private.mark_read(me, p_chat_id, max(m.created_at))
  from public.messages m
  where m.chat_id = p_chat_id
  having count(*) > 0;
end;
$$;

grant execute on function
  public.my_chats(),
  public.get_chat(uuid),
  public.chat_messages(uuid, timestamptz),
  public.send_message(uuid, uuid, text),
  public.mark_chat_read(uuid)
to authenticated;
