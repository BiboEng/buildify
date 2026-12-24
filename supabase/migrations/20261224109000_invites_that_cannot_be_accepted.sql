-- Two ways an invite could go wrong. Both functions are the same as before, apart from the comments
-- marked with what is new.

-- New: cancels waiting invites to a role that has no room left after its spots were reduced.
create or replace function private.save_roles(p_project_id uuid, p_roles jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  kept uuid[] := array(select i.id from private.role_inputs(p_roles) i where i.id is not null);
begin
  if coalesce(jsonb_array_length(p_roles), 0) not between 1 and 6
    or cardinality(kept) <> (select count(distinct id) from unnest(kept) as id)
  then
    raise exception 'invalid';
  end if;

  if exists (
    select from public.project_roles r
    left join private.role_inputs(p_roles) i on i.id = r.id
    where r.project_id = p_project_id
      and (select count(*) from public.project_members m where m.role_id = r.id)
        > case when i.skill = r.skill_id then i.spots else 0 end
  ) then
    raise exception 'role_in_use';
  end if;

  update public.invites i set status = 'cancelled'
  where i.project_id = p_project_id and i.status = 'pending' and i.role_id <> all (kept);

  delete from public.project_roles r
  where r.project_id = p_project_id and r.id <> all (kept);

  update public.project_roles r
  set skill_id = i.skill, spots = i.spots, position = i.position
  from private.role_inputs(p_roles) i
  where r.project_id = p_project_id and r.id = i.id;

  insert into public.project_roles (project_id, skill_id, spots, position)
  select p_project_id, i.skill, i.spots, i.position
  from private.role_inputs(p_roles) i
  where not exists (
    select from public.project_roles r where r.project_id = p_project_id and r.id = i.id
  );

  -- Fewer spots can fill a role, and then nobody can accept an invite to it any more.
  update public.invites i set status = 'cancelled'
  where i.project_id = p_project_id and i.status = 'pending' and not private.is_open_role(i.role_id);
end;
$$;

-- New: an invite that is cancelled while it is being accepted stays cancelled.
create or replace function public.answer_invite(p_invite_id uuid, p_accept boolean)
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
  -- Cancelling only takes the lock on the invite itself, so this has to hold that one as well.
  select * into the_invite from public.invites i where i.id = p_invite_id for update;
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

-- Invites that got stuck this way before.
update public.invites i set status = 'cancelled'
where i.status = 'pending' and not private.is_open_role(i.role_id);
