-- Inviting people into roles, answering, leaving and removing.

-- A match that is still going, if this person is part of it. Also takes the lock on the pair, so it
-- cannot be ended by a block or an unmatch before the caller is done with it.
create function private.active_match(p_me uuid, p_match_id uuid)
returns public.matches
language plpgsql
set search_path = ''
as $$
declare
  the_match public.matches;
begin
  perform private.lock_pair(m.person_a, m.person_b)
  from public.matches m
  where m.id = p_match_id and p_me in (m.person_a, m.person_b);

  select * into the_match
  from public.matches m
  where m.id = p_match_id and p_me in (m.person_a, m.person_b) and m.ended_at is null;
  if not found then
    raise exception 'not_found';
  end if;
  return the_match;
end;
$$;

create function private.is_open_role(p_role_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (select from private.open_roles r where r.id = p_role_id)
$$;

create function private.invite_json(i public.invites)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', i.id,
    'chatId', c.id,
    'project', private.project_summary_json(p),
    'roleId', r.id,
    'skill', r.skill_id,
    'from', private.person_json(i.from_id),
    'to', private.person_json(i.to_id),
    'status', i.status,
    'createdAt', private.iso(i.created_at)
  )
  from public.projects p
  join public.project_roles r on r.id = i.role_id
  join public.chats c on c.match_id = i.match_id
  where p.id = i.project_id
$$;

-- What the app can call -------------------------------------------------------------------------

-- Invites that wait for an answer, sent to you or by you.
create function public.my_invites()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  return (
    select coalesce(jsonb_agg(private.invite_json(i) order by i.created_at desc, i.id), '[]')
    from public.invites i
    where i.status = 'pending' and me in (i.from_id, i.to_id)
  );
end;
$$;

create function public.invite(p_match_id uuid, p_role_id uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  the_match public.matches := private.active_match(me, p_match_id);
  other uuid := case when the_match.person_a = me then the_match.person_b else the_match.person_a end;
  the_project public.projects;
  new_invite public.invites;
begin
  the_project := private.lock_own_project(
    me, (select r.project_id from public.project_roles r where r.id = p_role_id)
  );
  if the_match.project_id <> the_project.id then
    raise exception 'not_allowed';
  end if;
  if the_project.status = 'closed' then
    raise exception 'project_not_open';
  end if;
  if private.is_member(other, the_project.id) then
    raise exception 'already_on_team';
  end if;
  if not private.is_open_role(p_role_id) then
    raise exception 'role_full';
  end if;
  if exists (
    select from public.invites i
    where i.project_id = the_project.id and i.to_id = other and i.status = 'pending'
  ) then
    raise exception 'already_invited';
  end if;

  insert into public.invites (project_id, role_id, match_id, from_id, to_id)
  values (the_project.id, p_role_id, p_match_id, me, other)
  returning * into new_invite;
  return private.invite_json(new_invite);
end;
$$;

create function public.answer_invite(p_invite_id uuid, p_accept boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  the_invite public.invites;
  the_project public.projects;
begin
  select * into the_invite from public.invites i where i.id = p_invite_id and i.to_id = me;
  if not found then
    raise exception 'not_found';
  end if;

  -- Everyone who answers an invite to this project does so one at a time from here on. What was
  -- read before the locks may be out of date, so it is read again.
  perform private.lock_pair(me, the_invite.from_id);
  select * into the_project
  from public.projects p
  where p.id = the_invite.project_id
  for update;
  select * into the_invite from public.invites i where i.id = p_invite_id;
  if not found then
    raise exception 'not_found';
  end if;

  if the_invite.status <> 'pending' then
    -- Filling a role cancels its other invites. Say that, and not that someone took it back.
    if p_accept
      and the_invite.status = 'cancelled'
      and the_invite.role_id is not null
      and not private.is_open_role(the_invite.role_id)
    then
      raise exception 'role_full';
    end if;
    raise exception 'invite_not_open';
  end if;

  if p_accept is not true then
    update public.invites i set status = 'declined' where i.id = the_invite.id;
    return;
  end if;
  if the_project.status = 'closed' then
    raise exception 'project_not_open';
  end if;
  if not private.is_open_role(the_invite.role_id) then
    raise exception 'role_full';
  end if;

  update public.invites i set status = 'accepted' where i.id = the_invite.id;
  insert into public.project_members (project_id, person_id, role_id)
  values (the_project.id, me, the_invite.role_id);
  -- What the team wrote before you joined does not count as unread.
  perform private.mark_read(me, c.id, now()) from public.chats c where c.project_id = the_project.id;

  if not private.is_open_role(the_invite.role_id) then
    update public.invites i set status = 'cancelled'
    where i.role_id = the_invite.role_id and i.status = 'pending';
  end if;
end;
$$;

create function public.cancel_invite(p_invite_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  update public.invites i set status = 'cancelled'
  where i.id = p_invite_id and i.from_id = me and i.status = 'pending';
  if found then
    return;
  end if;
  if exists (select from public.invites i where i.id = p_invite_id and i.from_id = me) then
    raise exception 'invite_not_open';
  end if;
  raise exception 'not_found';
end;
$$;

create function public.leave_project(p_project_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  if exists (select from public.projects p where p.id = p_project_id and p.owner_id = me) then
    raise exception 'not_allowed';
  end if;
  delete from public.project_members m where m.project_id = p_project_id and m.person_id = me;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

create function public.remove_member(p_project_id uuid, p_person_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  perform private.lock_own_project(me, p_project_id);
  if p_person_id = me then
    raise exception 'not_allowed';
  end if;
  delete from public.project_members m
  where m.project_id = p_project_id and m.person_id = p_person_id;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

grant execute on function
  public.my_invites(),
  public.invite(uuid, uuid),
  public.answer_invite(uuid, boolean),
  public.cancel_invite(uuid),
  public.leave_project(uuid),
  public.remove_member(uuid, uuid)
to authenticated;
