-- Unmatching, blocking and reporting.

create function private.end_match(p_match_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.invites i set status = 'cancelled'
  where i.match_id = p_match_id and i.status = 'pending';
  update public.matches m set ended_at = now() where m.id = p_match_id and m.ended_at is null;
end;
$$;

-- What the app can call -------------------------------------------------------------------------

-- Closes the chat for both, for good. Someone who already joined a team stays on it.
create function public.unmatch(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.end_match((private.active_match(private.me(), p_match_id)).id);
end;
$$;

-- Hides both people from each other everywhere. What is hidden from then on is decided wherever it
-- is read. What they already had together ends here: matches, invites, and being on a team that the
-- other one owns.
create function public.block_person(p_person_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  if p_person_id = me then
    raise exception 'invalid';
  end if;
  perform private.lock_pair(me, p_person_id);
  if not exists (select from public.profiles p where p.id = p_person_id) then
    raise exception 'not_found';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, p_person_id) on conflict do nothing;

  -- The projects they share come first and in a fixed order, so this never waits for someone who is
  -- waiting for us.
  perform from public.projects p
  where (p.owner_id = me and private.is_member(p_person_id, p.id))
    or (p.owner_id = p_person_id and private.is_member(me, p.id))
  order by p.id
  for update;

  perform private.end_match(m.id)
  from public.matches m
  where m.person_a = least(me, p_person_id)
    and m.person_b = greatest(me, p_person_id)
    and m.ended_at is null;

  delete from public.project_members m
  using public.projects p
  where p.id = m.project_id
    and ((p.owner_id = me and m.person_id = p_person_id)
      or (p.owner_id = p_person_id and m.person_id = me));
end;
$$;

-- What the block ended stays ended.
create function public.unblock_person(p_person_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  delete from public.blocks b where b.blocker_id = me and b.blocked_id = p_person_id;
end;
$$;

create function public.blocked_people()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  return (
    select coalesce(
      jsonb_agg(private.person_json(b.blocked_id) order by b.created_at desc, b.blocked_id), '[]'
    )
    from public.blocks b
    where b.blocker_id = me
  );
end;
$$;

-- A report about someone always goes through. If the project it mentions is gone, or the message is
-- not one this person can read, it is saved without that part. Refusing would lose the report, and
-- would tell people which ids exist.
create function public.report_person(
  p_person_id uuid,
  p_reason public.report_reason,
  p_details text,
  p_project_id uuid default null,
  p_message_id uuid default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  if p_person_id = me then
    raise exception 'invalid';
  end if;
  if not exists (select from public.profiles p where p.id = p_person_id) then
    raise exception 'not_found';
  end if;
  insert into public.reports (reporter_id, person_id, project_id, message_id, reason, details)
  values (
    me,
    p_person_id,
    (select p.id from public.projects p where p.id = p_project_id),
    (
      select m.id from public.messages m
      where m.id = p_message_id
        and m.sender_id = p_person_id
        and m.chat_id in (select c.id from private.chats_of(me) c)
    ),
    p_reason,
    p_details
  );
end;
$$;

grant execute on function
  public.unmatch(uuid),
  public.block_person(uuid),
  public.unblock_person(uuid),
  public.blocked_people(),
  public.report_person(uuid, public.report_reason, text, uuid, uuid)
to authenticated;
