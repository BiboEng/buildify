-- Live updates: a short note to everyone who should look again.
--
-- A note says what kind of thing changed and never what it says. The app then asks for it like any
-- other time, so the usual rules decide what each person gets to see.
--
-- Every person has one private channel. Who gets a note is worked out when it is sent. Realtime only
-- checks access when someone joins a channel, so with one channel per chat, a person who was removed
-- or blocked would keep receiving until their session runs out.

create policy "People listen to their own channel"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'user:' || (select auth.uid())::text
  );
-- There is no policy for sending, so only the database can.

create function private.tell(p_people uuid[], p_change jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform realtime.send(p_change, 'change', 'user:' || person, true)
  from (select distinct unnest(p_people) as person) people
  where person is not null;
end;
$$;

-- Everyone who can open a chat right now. The other way round from private.chats_of.
create function private.chat_people(p_chat_id uuid)
returns setof uuid
language sql stable
set search_path = ''
as $$
  select unnest(array[m.person_a, m.person_b])
  from public.chats c
  join public.matches m on m.id = c.match_id
  where c.id = p_chat_id and m.ended_at is null
  union all
  select m.person_id
  from public.chats c
  join public.project_members m on m.project_id = c.project_id
  where c.id = p_chat_id
$$;

create function private.team(p_project_id uuid)
returns uuid[]
language sql stable
set search_path = ''
as $$
  select array(select m.person_id from public.project_members m where m.project_id = p_project_id)
$$;

create function private.tell_about_message()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.tell(
    array(
      select person from private.chat_people(new.chat_id) as person
      where not private.is_blocked(person, new.sender_id)
    ),
    jsonb_build_object('type', 'message', 'chatId', new.chat_id)
  );
  return null;
end;
$$;

create function private.tell_about_match()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  the_match public.matches := coalesce(new, old);
begin
  perform private.tell(
    array[the_match.person_a, the_match.person_b], jsonb_build_object('type', 'chats')
  );
  return null;
end;
$$;

-- Someone joined or left: the team sees a new list, and that person gains or loses the group chat.
create function private.tell_about_member()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  member public.project_members := coalesce(new, old);
  people uuid[] := private.team(member.project_id) || member.person_id;
begin
  perform private.tell(
    people, jsonb_build_object('type', 'project', 'projectId', member.project_id)
  );
  perform private.tell(people, jsonb_build_object('type', 'chats'));
  return null;
end;
$$;

create function private.tell_about_project()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.tell(
    private.team(new.id), jsonb_build_object('type', 'project', 'projectId', new.id)
  );
  return null;
end;
$$;

create function private.tell_about_invite()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  the_invite public.invites := coalesce(new, old);
begin
  perform private.tell(
    array[the_invite.from_id, the_invite.to_id], jsonb_build_object('type', 'invites')
  );
  return null;
end;
$$;

-- Matches and teams that end because of a block send their own notes. This one is for two people
-- who are both on someone else's team, where each other's messages disappear from the group chat.
create function private.tell_about_block()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.tell(array[new.blocker_id, new.blocked_id], jsonb_build_object('type', 'chats'));
  return null;
end;
$$;

create trigger tell_about_message
  after insert on public.messages
  for each row execute function private.tell_about_message();
create trigger tell_about_match
  after insert or delete or update of ended_at on public.matches
  for each row execute function private.tell_about_match();
create trigger tell_about_member
  after insert or delete on public.project_members
  for each row execute function private.tell_about_member();
create trigger tell_about_project
  after update on public.projects
  for each row execute function private.tell_about_project();
create trigger tell_about_invite
  after insert or delete or update of status on public.invites
  for each row execute function private.tell_about_invite();
create trigger tell_about_block
  after insert on public.blocks
  for each row execute function private.tell_about_block();
