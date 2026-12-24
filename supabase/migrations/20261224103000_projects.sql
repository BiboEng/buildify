-- Projects, their roles and who can see them.

-- Roles with at least one spot left.
create view private.open_roles as
  select r.*
  from public.project_roles r
  where r.spots > (select count(*) from public.project_members m where m.role_id = r.id);

-- Only these projects are in the deck, and only these can be liked.
create function private.is_hiring(p_project_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select from public.projects p
    join private.open_roles r on r.project_id = p.id
    where p.id = p_project_id and p.status = 'open'
  )
$$;

create function private.is_member(p_person_id uuid, p_project_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select from public.project_members m
    where m.project_id = p_project_id and m.person_id = p_person_id
  )
$$;

-- Anyone can see an open project. After that it takes a reason: being on the team, having matched
-- on it, or having an invite to it. Never when the owner and you blocked each other.
create function private.can_see_project(p_person_id uuid, p_project_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select from public.projects p
    where p.id = p_project_id
      and not private.is_blocked(p_person_id, p.owner_id)
      and (
        p.status = 'open'
        or private.is_member(p_person_id, p.id)
        or exists (
          select from public.matches m
          where m.project_id = p.id
            and m.ended_at is null
            and p_person_id in (m.person_a, m.person_b)
        )
        or exists (
          select from public.invites i
          where i.project_id = p.id and i.to_id = p_person_id and i.status = 'pending'
        )
      )
  )
$$;

-- Returns your own project and keeps everyone else from changing it, or its team, until you are
-- done. Two people can never take the last spot in a role because of this lock.
create function private.lock_own_project(p_me uuid, p_project_id uuid)
returns public.projects
language plpgsql
set search_path = ''
as $$
declare
  found_project public.projects;
begin
  select * into found_project from public.projects p where p.id = p_project_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if found_project.owner_id <> p_me then
    raise exception 'not_allowed';
  end if;
  return found_project;
end;
$$;

-- JSON ----------------------------------------------------------------------------------------

create function private.project_summary_json(p public.projects)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'ownerId', p.owner_id,
    'title', p.title,
    'coverUrl', p.cover_path
  )
$$;

create function private.project_json(p public.projects)
returns jsonb
language sql stable
set search_path = ''
as $$
  select private.project_summary_json(p) || jsonb_build_object(
    'owner', private.person_json(p.owner_id),
    'pitch', p.pitch,
    'description', p.description,
    'stage', p.stage,
    'status', p.status,
    'isRemote', p.is_remote,
    'city', p.city,
    'school', p.school,
    'links', p.links,
    'createdAt', private.iso(p.created_at),
    'roles', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id,
        'skill', r.skill_id,
        'spots', r.spots,
        'filled', (select count(*) from public.project_members m where m.role_id = r.id)
      ) order by r.position), '[]')
      from public.project_roles r
      where r.project_id = p.id
    )
  )
$$;

-- With the team, leaving out anyone the person asking has blocked or was blocked by.
create function private.project_detail_json(p_me uuid, p_project_id uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select private.project_json(p) || jsonb_build_object(
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'person', private.person_json(m.person_id),
        'isOwner', m.person_id = p.owner_id,
        'roleId', m.role_id,
        'skill', r.skill_id,
        'joinedAt', private.iso(m.joined_at)
      ) order by (m.person_id = p.owner_id) desc, m.joined_at, m.person_id), '[]')
      from public.project_members m
      left join public.project_roles r on r.id = m.role_id
      where m.project_id = p.id and not private.is_blocked(p_me, m.person_id)
    ),
    'teamChatId', (
      select c.id from public.chats c
      where c.project_id = p.id and private.is_member(p_me, p.id)
    )
  )
  from public.projects p
  where p.id = p_project_id
$$;

-- Roles ---------------------------------------------------------------------------------------

create function private.role_inputs(p_roles jsonb)
returns table (id uuid, skill text, spots smallint, "position" bigint)
language sql immutable
set search_path = ''
as $$
  select *
  from rows from (jsonb_to_recordset(p_roles) as (id uuid, skill text, spots smallint))
    with ordinality
$$;

-- Makes the roles of a project match the list from the form. A role keeps its id, its people and
-- its invites as long as it is still on the list.
create function private.save_roles(p_project_id uuid, p_roles jsonb)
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
end;
$$;

-- What the app can call -------------------------------------------------------------------------

create function public.my_projects()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  return (
    select coalesce(jsonb_agg(
      private.project_json(p) || jsonb_build_object(
        'isOwner', p.owner_id = me,
        'memberCount', (select count(*) from public.project_members m where m.project_id = p.id),
        'teamChatId', c.id
      )
      order by (p.owner_id = me) desc, p.created_at desc, p.id
    ), '[]')
    from public.projects p
    join public.chats c on c.project_id = p.id
    where p.id in (select m.project_id from public.project_members m where m.person_id = me)
  );
end;
$$;

create function public.get_project(p_project_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  if not private.can_see_project(me, p_project_id) then
    raise exception 'not_found';
  end if;
  return private.project_detail_json(me, p_project_id);
end;
$$;

-- `p_input` is the form under its names in the app. With a match, the project starts with an invite
-- for the other person, into the role for `p_partner_skill`.
create function public.create_project(
  p_input jsonb,
  p_match_id uuid default null,
  p_partner_skill text default null
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me_if_ready();
  the_match public.matches;
  partner_role uuid;
  saved public.projects;
begin
  perform private.check_image(me, p_input ->> 'coverPath');

  insert into public.projects (
    owner_id, title, pitch, description, cover_path, stage, is_remote, city, school, links
  )
  values (
    me,
    p_input ->> 'title',
    p_input ->> 'pitch',
    p_input ->> 'description',
    p_input ->> 'coverPath',
    (p_input ->> 'stage')::public.project_stage,
    (p_input ->> 'isRemote')::boolean,
    p_input ->> 'city',
    p_input ->> 'school',
    private.texts(p_input -> 'links')
  )
  returning * into saved;

  perform private.save_roles(saved.id, p_input -> 'roles');
  insert into public.project_members (project_id, person_id, joined_at)
  values (saved.id, me, saved.created_at);
  insert into public.chats (project_id, created_at) values (saved.id, saved.created_at);

  if p_match_id is not null then
    the_match := private.active_match(me, p_match_id);
    select r.id into partner_role
    from public.project_roles r
    where r.project_id = saved.id and r.skill_id = p_partner_skill;
    if the_match.project_id is not null or partner_role is null then
      raise exception 'invalid';
    end if;
    perform public.invite(p_match_id, partner_role);
  end if;

  return private.project_detail_json(me, saved.id);
end;
$$;

-- The cover stays as it is unless `p_input` mentions it. `replacedImage` in the answer is a picture
-- that nothing uses any more, for the app to delete.
create function public.update_project(p_project_id uuid, p_input jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  old_cover text := (private.lock_own_project(me, p_project_id)).cover_path;
  new_cover text := case when p_input ? 'coverPath' then p_input ->> 'coverPath' else old_cover end;
begin
  if new_cover is distinct from old_cover then
    perform private.check_image(me, new_cover);
  end if;
  perform private.save_roles(p_project_id, p_input -> 'roles');

  update public.projects p set
    title = p_input ->> 'title',
    pitch = p_input ->> 'pitch',
    description = p_input ->> 'description',
    cover_path = new_cover,
    stage = (p_input ->> 'stage')::public.project_stage,
    is_remote = (p_input ->> 'isRemote')::boolean,
    city = p_input ->> 'city',
    school = p_input ->> 'school',
    links = private.texts(p_input -> 'links'),
    updated_at = now()
  where p.id = p_project_id;

  return private.project_detail_json(me, p_project_id) || jsonb_build_object(
    'replacedImage', case when new_cover is distinct from old_cover then old_cover end
  );
end;
$$;

create function public.set_project_status(p_project_id uuid, p_status public.project_status)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_own_project(private.me(), p_project_id);
  update public.projects p set status = p_status, updated_at = now() where p.id = p_project_id;
  if p_status = 'closed' then
    update public.invites i set status = 'cancelled'
    where i.project_id = p_project_id and i.status = 'pending';
  end if;
end;
$$;

grant execute on function
  public.my_projects(),
  public.get_project(uuid),
  public.create_project(jsonb, uuid, text),
  public.update_project(uuid, jsonb),
  public.set_project_status(uuid, public.project_status)
to authenticated;
