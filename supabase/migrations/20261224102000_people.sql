-- Accounts and profiles, and the helpers that every later migration builds on.
--
-- Functions in `public` are what the app can call. They run with the rights of their owner, so each
-- one starts by asking `private.me()` who is calling and never takes that from an argument. When
-- something is refused they raise a code from src/domain/errors.ts, which the app turns into words.
--
-- They return JSON in the shape of the types in src/domain/types.ts. Pictures are the one
-- exception: `photoUrl` and `coverUrl` hold the path in the images bucket, and the app adds the
-- address of the server it is talking to.

-- Who is asking -------------------------------------------------------------------------------

-- A token works for up to an hour after its account was deleted, so having one is not enough.
create function private.me()
returns uuid
language plpgsql stable
set search_path = ''
as $$
declare
  me uuid := (select p.id from public.profiles p where p.id = auth.uid());
begin
  if me is null then
    raise exception 'signed_out';
  end if;
  return me;
end;
$$;

-- For things that only make sense once other people can see your profile.
create function private.me_if_ready()
returns uuid
language plpgsql stable
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  if exists (select from public.profiles p where p.id = me and p.onboarding_step is not null) then
    raise exception 'not_allowed';
  end if;
  return me;
end;
$$;

-- What two people are to each other -------------------------------------------------------------

create function private.is_blocked(p_a uuid, p_b uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select from public.blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a)
  )
$$;

-- Swipes, invites, unmatching and blocking all take this first and hold it until they are done, so
-- two things that happen between the same two people can never pass each other halfway.
create function private.lock_pair(p_a uuid, p_b uuid)
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(
    hashtextextended(least(p_a, p_b)::text || greatest(p_a, p_b)::text, 0)
  )
$$;

-- JSON ----------------------------------------------------------------------------------------

-- The same format as toISOString(), so times can be compared as text.
create function private.iso(p_time timestamptz)
returns text
language sql stable
set search_path = ''
as $$
  select to_char(p_time at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

create function private.person_json(p_person_id uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'photoUrl', p.photo_path)
  from public.profiles p
  where p.id = p_person_id
$$;

create function private.profile_json(p public.profiles)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'photoUrl', p.photo_path,
    'bio', p.bio,
    'school', p.school,
    'city', p.city,
    'skills', p.skills,
    'interests', p.interests,
    'hoursPerWeek', p.hours_per_week,
    'githubUrl', p.github_url,
    'portfolioUrls', p.portfolio_urls,
    'intent', p.intent
  )
$$;

create function private.my_profile_json(p_me uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select private.profile_json(p) || jsonb_build_object('onboardingStep', p.onboarding_step)
  from public.profiles p
  where p.id = p_me
$$;

create function private.texts(p_list jsonb)
returns text[]
language sql immutable
set search_path = ''
as $$
  select array(select jsonb_array_elements_text(p_list))
$$;

-- Signing up ----------------------------------------------------------------------------------

-- Every account starts with an empty profile. Without the confirmation there is no account at all,
-- however it was created.
create function private.add_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ->> 'is_adult' is distinct from 'true' then
    raise exception 'New accounts have to confirm that they are 18 or older.';
  end if;
  insert into public.profiles (id, adult_confirmed_at) values (new.id, now());
  return null;
end;
$$;

create trigger add_profile
  after insert on auth.users
  for each row execute function private.add_profile();

-- What the app can call -------------------------------------------------------------------------

create function public.my_profile()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select private.my_profile_json(private.me())
$$;

create function public.get_profile(p_person_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  profile jsonb := (
    select private.profile_json(p)
    from public.profiles p
    where p.id = p_person_id
      and (p.id = me or (p.onboarding_step is null and not private.is_blocked(me, p.id)))
  );
begin
  if profile is null then
    raise exception 'not_found';
  end if;
  return profile;
end;
$$;

-- `p_changes` has the fields to change under their names in the app. The rest stays as it is.
-- `replacedImage` in the answer is a picture that nothing uses any more, for the app to delete.
create function public.update_profile(p_changes jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  old_photo text := (select p.photo_path from public.profiles p where p.id = me for update);
  new_photo text := case when p_changes ? 'photoPath' then p_changes ->> 'photoPath' else old_photo end;
begin
  if new_photo is distinct from old_photo then
    perform private.check_image(me, new_photo);
  end if;

  update public.profiles p set
    photo_path = new_photo,
    name = case when p_changes ? 'name' then p_changes ->> 'name' else p.name end,
    bio = case when p_changes ? 'bio' then p_changes ->> 'bio' else p.bio end,
    school = case when p_changes ? 'school' then p_changes ->> 'school' else p.school end,
    city = case when p_changes ? 'city' then p_changes ->> 'city' else p.city end,
    skills = case when p_changes ? 'skills'
      then private.texts(p_changes -> 'skills') else p.skills end,
    interests = case when p_changes ? 'interests'
      then private.texts(p_changes -> 'interests') else p.interests end,
    hours_per_week = case when p_changes ? 'hoursPerWeek'
      then (p_changes ->> 'hoursPerWeek')::smallint else p.hours_per_week end,
    github_url = case when p_changes ? 'githubUrl' then p_changes ->> 'githubUrl' else p.github_url end,
    portfolio_urls = case when p_changes ? 'portfolioUrls'
      then private.texts(p_changes -> 'portfolioUrls') else p.portfolio_urls end,
    intent = case when p_changes ? 'intent'
      then (p_changes ->> 'intent')::public.intent else p.intent end
  where p.id = me;

  return private.my_profile_json(me) || jsonb_build_object(
    'replacedImage', case when new_photo is distinct from old_photo then old_photo end
  );
end;
$$;

create function public.complete_onboarding_step(p_step public.onboarding_step, p_changes jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
  answer jsonb := public.update_profile(p_changes);
begin
  -- Going back to change an earlier step never loses the progress already made.
  update public.profiles p
  set onboarding_step = (
    select min(step)
    from unnest(enum_range(null::public.onboarding_step)) as step
    where step > p_step
  )
  where p.id = me and p.onboarding_step = p_step;

  return answer || private.my_profile_json(me);
end;
$$;

-- Everything that belongs to the person goes with the account: every table points back to it. The
-- app deletes their pictures first, because those can only be deleted through the Storage API.
create function public.delete_account()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.me();
begin
  delete from auth.users u where u.id = me;
end;
$$;

grant execute on function
  public.my_profile(),
  public.get_profile(uuid),
  public.update_profile(jsonb),
  public.complete_onboarding_step(public.onboarding_step, jsonb),
  public.delete_account()
to authenticated;
