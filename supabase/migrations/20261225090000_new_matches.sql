-- Matches that happened while someone was away.
--
-- Whoever swipes second sees the match straight away. The other person may have closed the app hours
-- ago, so the match remembers that they have not seen it yet, until they have.

-- Null once both have seen it, which is also right for every match from before this.
alter table public.matches
  add column unseen_by uuid references public.profiles (id) on delete cascade,
  add constraint unseen_by_one_of_them check (unseen_by in (person_a, person_b));
create index on public.matches (unseen_by) where unseen_by is not null;

-- The same as before, except that a match starts out unseen by the other person.
create or replace function public.swipe(
  p_target_id uuid,
  p_direction public.swipe_direction,
  p_project_id uuid default null
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me_if_ready();
  owner_id uuid;
  new_match_id uuid;
  new_chat_id uuid;
begin
  if p_target_id = me then
    raise exception 'invalid';
  end if;
  -- When both swipe at the same moment, the second one waits here until the first is saved, and
  -- then finds the other like. That is what makes it exactly one match.
  perform private.lock_pair(me, p_target_id);

  if private.is_blocked(me, p_target_id) or not exists (
    select from public.profiles p where p.id = p_target_id and p.onboarding_step is null
  ) then
    raise exception 'not_found';
  end if;
  if p_project_id is not null then
    select p.owner_id into owner_id from public.projects p where p.id = p_project_id;
    if owner_id is null then
      raise exception 'not_found';
    end if;
    if owner_id not in (me, p_target_id) then
      raise exception 'not_allowed';
    end if;
    if p_direction = 'like' and not private.is_hiring(p_project_id) then
      raise exception 'project_not_open';
    end if;
  end if;

  if private.has_matched(me, p_target_id, p_project_id) then
    return jsonb_build_object('match', null);
  end if;

  -- Swiping again on a card that came back replaces the old answer, and makes it the latest one.
  delete from public.swipes s
  where s.actor_id = me
    and s.target_id = p_target_id
    and s.project_id is not distinct from p_project_id;
  insert into public.swipes (actor_id, target_id, project_id, direction)
  values (me, p_target_id, p_project_id, p_direction);

  if p_direction = 'pass' or not exists (
    select from public.swipes s
    where s.actor_id = p_target_id
      and s.target_id = me
      and s.project_id is not distinct from p_project_id
      and s.direction = 'like'
  ) then
    return jsonb_build_object('match', null);
  end if;

  insert into public.matches (person_a, person_b, project_id, unseen_by)
  values (least(me, p_target_id), greatest(me, p_target_id), p_project_id, p_target_id)
  returning id into new_match_id;
  insert into public.chats (match_id) values (new_match_id) returning id into new_chat_id;
  return jsonb_build_object(
    'match', jsonb_build_object('id', new_match_id, 'chatId', new_chat_id)
  );
end;
$$;

-- The same as before, with `isNew`.
create or replace function private.chat_json(p_me uuid, p_chat public.chats)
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
        'isNew', m.unseen_by is not distinct from p_me,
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

-- The same as before. Whoever opens the chat has also seen the match.
create or replace function public.mark_chat_read(p_chat_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  perform private.check_chat(me, p_chat_id);
  update public.matches m set unseen_by = null
  from public.chats c
  where c.id = p_chat_id and m.id = c.match_id and m.unseen_by = me;

  -- Up to the newest message there is, and not up to now: one may be on its way this very moment.
  perform private.mark_read(me, p_chat_id, max(m.created_at))
  from public.messages m
  where m.chat_id = p_chat_id
  having count(*) > 0;
end;
$$;

-- Matches of other people are skipped and not refused, so this never says which ones exist.
create function public.mark_matches_seen(p_match_ids uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  update public.matches m set unseen_by = null
  where m.id = any (p_match_ids) and m.unseen_by = me;
end;
$$;

grant execute on function public.mark_matches_seen(uuid[]) to authenticated;
