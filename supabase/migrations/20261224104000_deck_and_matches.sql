-- The deck: who is in it, in what order, and what happens when you swipe.

-- Order ---------------------------------------------------------------------------------------

-- The same numbers as RANK in src/domain/ranking.ts. A database test compares the two.
-- `p_near` is the same city, or a remote project, which is as close as one in your own city.
create function private.rank_score(
  p_matched_skills integer,
  p_new_areas integer,
  p_shared_interests integer,
  p_same_school boolean,
  p_near boolean,
  p_liked_you boolean
)
returns integer
language sql immutable
set search_path = ''
as $$
  select p_matched_skills * 100
    + least(p_new_areas, 3) * 40
    + least(p_shared_interests, 3) * 25
    + case when p_same_school then 30 else 0 end
    + case when p_near then 15 else 0 end
    + case when p_liked_you then 150 else 0 end
$$;

-- Who is left to show -------------------------------------------------------------------------

-- People this person never sees again: whoever they blocked, and whoever blocked them.
create function private.hidden_people(p_me uuid)
returns table (id uuid)
language sql stable
set search_path = ''
as $$
  select b.blocked_id from public.blocks b where b.blocker_id = p_me
  union
  select b.blocker_id from public.blocks b where b.blocked_id = p_me
$$;

-- Cards that are not in this person's deck: ones they liked, ones they passed on in the last 30
-- days, and everyone they ever matched with on the same project.
create function private.answered_cards(p_me uuid)
returns table (person_id uuid, project_id uuid)
language sql stable
set search_path = ''
as $$
  select s.target_id, s.project_id
  from public.swipes s
  where s.actor_id = p_me
    and (s.direction = 'like' or s.created_at > now() - interval '30 days')
  union
  select case when m.person_a = p_me then m.person_b else m.person_a end, m.project_id
  from public.matches m
  where p_me in (m.person_a, m.person_b)
$$;

-- Every card for someone looking for a project: projects first in the query, then people who are
-- looking too. The score never leaves the database.
create function private.looking_cards(p_me uuid)
returns table (
  kind text,
  id uuid,
  matched_skills text[],
  new_skills text[],
  shared_interests text[],
  same_school boolean,
  same_city boolean,
  score integer,
  created_at timestamptz
)
language sql stable
set search_path = ''
as $$
  with me as (
    select
      p.*,
      -- Every skill in an area this person has nothing in.
      array(
        select s.id from public.skills s
        where s.area not in (select own.area from public.skills own where own.id = any (p.skills))
      ) as skills_i_lack
    from public.profiles p
    where p.id = p_me
  ),
  liked_me as materialized (
    select s.actor_id as person_id, s.project_id
    from public.swipes s
    where s.target_id = p_me and s.direction = 'like'
  ),
  answered as materialized (select * from private.answered_cards(p_me)),
  hidden as materialized (select h.id from private.hidden_people(p_me) h),
  projects as (
    select
      p.id,
      roles.matched,
      coalesce(p.school_key = me.school_key, false) as same_school,
      coalesce(p.city_key = me.city_key, false) as same_city,
      p.is_remote,
      exists (
        select from liked_me l where l.person_id = p.owner_id and l.project_id = p.id
      ) as liked_you,
      p.created_at
    from me
    join public.projects p on p.status = 'open' and p.owner_id <> me.id
    cross join lateral (
      select
        count(*) as open_count,
        coalesce(
          array_agg(r.skill_id order by r.position) filter (where r.skill_id = any (me.skills)), '{}'
        ) as matched
      from private.open_roles r
      where r.project_id = p.id
    ) roles
    where roles.open_count > 0
      and p.owner_id not in (select hidden.id from hidden)
      and not exists (
        select from answered a where a.person_id = p.owner_id and a.project_id = p.id
      )
      and not private.is_member(me.id, p.id)
  ),
  people as (
    select
      p.id,
      fresh.skills as new_skills,
      fresh.area_count,
      shared.interests,
      coalesce(p.school_key = me.school_key, false) as same_school,
      coalesce(p.city_key = me.city_key, false) as same_city,
      exists (
        select from liked_me l where l.person_id = p.id and l.project_id is null
      ) as liked_you,
      p.created_at
    from me
    join public.profiles p
      on p.id <> me.id and p.onboarding_step is null and p.intent <> 'has_project'
    cross join lateral (
      select
        coalesce(array_agg(own.id order by own.place), '{}') as skills,
        count(distinct s.area) as area_count
      from unnest(p.skills) with ordinality as own (id, place)
      join public.skills s on s.id = own.id
      where own.id = any (me.skills_i_lack)
    ) fresh
    cross join lateral (
      select coalesce(array_agg(own.id order by own.place), '{}') as interests
      from unnest(p.interests) with ordinality as own (id, place)
      where own.id = any (me.interests)
    ) shared
    where p.id not in (select hidden.id from hidden)
      and not exists (
        select from answered a where a.person_id = p.id and a.project_id is null
      )
  )
  select
    'project', p.id, p.matched, '{}'::text[], '{}'::text[], p.same_school, p.same_city,
    private.rank_score(
      cardinality(p.matched), 0, 0, p.same_school, p.same_city or p.is_remote, p.liked_you
    ),
    p.created_at
  from projects p
  union all
  select
    'person', p.id, '{}'::text[], p.new_skills, p.interests, p.same_school, p.same_city,
    private.rank_score(
      0, p.area_count::integer, cardinality(p.interests), p.same_school, p.same_city, p.liked_you
    ),
    p.created_at
  from people p
$$;

-- Every card for an owner hiring for one of their projects: people who are looking.
create function private.hiring_cards(p_me uuid, p_project_id uuid)
returns table (
  kind text,
  id uuid,
  matched_skills text[],
  new_skills text[],
  shared_interests text[],
  same_school boolean,
  same_city boolean,
  score integer,
  created_at timestamptz
)
language sql stable
set search_path = ''
as $$
  with project as (
    select
      p.*,
      array(
        select r.skill_id from private.open_roles r where r.project_id = p.id order by r.position
      ) as needed
    from public.projects p
    where p.id = p_project_id and p.status = 'open'
  ),
  answered as materialized (select * from private.answered_cards(p_me)),
  people as (
    select
      p.id,
      fit.matched,
      coalesce(p.school_key = project.school_key, false) as same_school,
      coalesce(p.city_key = project.city_key, false) as same_city,
      project.is_remote,
      exists (
        select from public.swipes s
        where s.actor_id = p.id
          and s.target_id = p_me
          and s.project_id = project.id
          and s.direction = 'like'
      ) as liked_you,
      p.created_at
    from project
    join public.profiles p
      on p.id <> p_me and p.onboarding_step is null and p.intent <> 'has_project'
    cross join lateral (
      select coalesce(array_agg(role.skill order by role.place), '{}') as matched
      from unnest(project.needed) with ordinality as role (skill, place)
      where role.skill = any (p.skills)
    ) fit
    where cardinality(project.needed) > 0
      and p.id not in (select h.id from private.hidden_people(p_me) h)
      and not exists (
        select from answered a where a.person_id = p.id and a.project_id = project.id
      )
      and not private.is_member(p.id, project.id)
  )
  select
    'person', p.id, p.matched, '{}'::text[], '{}'::text[], p.same_school, p.same_city,
    private.rank_score(
      cardinality(p.matched), 0, 0, p.same_school, p.same_city or p.is_remote, p.liked_you
    ),
    p.created_at
  from people p
$$;

-- Whether two people ever matched on this, even if one of them ended it since.
create function private.has_matched(p_a uuid, p_b uuid, p_project_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select from public.matches m
    where m.person_a = least(p_a, p_b)
      and m.person_b = greatest(p_a, p_b)
      and m.project_id is not distinct from p_project_id
  )
$$;

-- What the app can call -------------------------------------------------------------------------

-- The 30 best cards, best first. With a project you own you see people for it, and without one you
-- see projects and people who are looking, like you.
create function public.deck_cards(p_project_id uuid default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me_if_ready();
  owner_id uuid := (select p.owner_id from public.projects p where p.id = p_project_id);
begin
  if p_project_id is not null and owner_id is null then
    raise exception 'not_found';
  end if;
  if p_project_id is not null and owner_id <> me then
    raise exception 'not_allowed';
  end if;

  return (
    with best as (
      select row_number() over (order by c.score desc, c.created_at desc, c.id) as place, c.*
      from (
        select * from private.looking_cards(me) where p_project_id is null
        union all
        select * from private.hiring_cards(me, p_project_id) where p_project_id is not null
      ) c
      order by place
      limit 30
    )
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'kind', b.kind,
        'facts', jsonb_build_object(
          'matchedSkills', b.matched_skills,
          'newSkills', b.new_skills,
          'sharedInterests', b.shared_interests,
          'sameSchool', b.same_school,
          'sameCity', b.same_city
        )
      ) || case b.kind
        when 'project' then jsonb_build_object(
          'project', (select private.project_json(p) from public.projects p where p.id = b.id)
        )
        else jsonb_build_object(
          'person', (select private.profile_json(p) from public.profiles p where p.id = b.id),
          'projectId', p_project_id
        )
      end
      order by b.place
    ), '[]')
    from best b
  );
end;
$$;

-- Swiping on a project is a swipe on its owner, with the project next to it. An owner swiping on a
-- person names the project they are hiring for. Two people match when both liked each other with the
-- same project, or both without one.
create function public.swipe(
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

  insert into public.matches (person_a, person_b, project_id)
  values (least(me, p_target_id), greatest(me, p_target_id), p_project_id)
  returning id into new_match_id;
  insert into public.chats (match_id) values (new_match_id) returning id into new_chat_id;
  return jsonb_build_object(
    'match', jsonb_build_object('id', new_match_id, 'chatId', new_chat_id)
  );
end;
$$;

create function public.undo_swipe(p_target_id uuid, p_project_id uuid default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  last_swipe public.swipes;
begin
  perform private.lock_pair(me, p_target_id);
  select * into last_swipe
  from public.swipes s
  where s.actor_id = me
  order by s.id desc
  limit 1;

  if last_swipe.id is null
    or last_swipe.target_id is distinct from p_target_id
    or last_swipe.project_id is distinct from p_project_id
    or private.has_matched(me, p_target_id, p_project_id)
  then
    raise exception 'cannot_undo';
  end if;
  delete from public.swipes s where s.id = last_swipe.id;
end;
$$;

grant execute on function
  public.deck_cards(uuid),
  public.swipe(uuid, public.swipe_direction, uuid),
  public.undo_swipe(uuid, uuid)
to authenticated;
