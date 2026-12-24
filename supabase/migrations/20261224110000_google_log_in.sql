-- Logging in with Google.
--
-- Google does not pass on whether someone said they are 18 or older. Those accounts start without
-- that confirmation, and it is asked for in the first step of onboarding. Nobody gets past that step
-- without it, so nobody else can see them and they can do nothing yet.

alter table public.profiles alter column adult_confirmed_at drop not null;
alter table public.profiles add constraint adults_only check (
  adult_confirmed_at is not null or onboarding_step is not distinct from 'about'
);

-- `raw_app_meta_data` is written by Auth. People can only choose what is in `raw_user_meta_data`, so
-- signing up with an email still takes the confirmation.
create or replace function private.add_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  is_adult boolean := new.raw_user_meta_data ->> 'is_adult' is not distinct from 'true';
begin
  if not is_adult and new.raw_app_meta_data ->> 'provider' is distinct from 'google' then
    raise exception 'New accounts have to confirm that they are 18 or older.';
  end if;
  insert into public.profiles (id, adult_confirmed_at)
  values (new.id, case when is_adult then now() end);
  return null;
end;
$$;

create or replace function private.my_profile_json(p_me uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select private.profile_json(p) || jsonb_build_object(
    'onboardingStep', p.onboarding_step,
    'hasConfirmedAge', p.adult_confirmed_at is not null
  )
  from public.profiles p
  where p.id = p_me
$$;

-- The same as before, with `isAdult`.
create or replace function public.update_profile(p_changes jsonb)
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
      then (p_changes ->> 'intent')::public.intent else p.intent end,
    -- Only ever set once, and never taken back.
    adult_confirmed_at = case when p_changes ->> 'isAdult' = 'true'
      then coalesce(p.adult_confirmed_at, now()) else p.adult_confirmed_at end
  where p.id = me;

  return private.my_profile_json(me) || jsonb_build_object(
    'replacedImage', case when new_photo is distinct from old_photo then old_photo end
  );
end;
$$;
