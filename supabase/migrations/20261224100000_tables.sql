-- Buildify's tables, with the limits from src/domain/validation.ts.
--
-- Nobody reads or writes these tables directly. The app calls the functions in later migrations,
-- which decide what the signed-in person may see and do. Row-level security is on for every table
-- and no table has a policy, so even a grant added by mistake would show nothing.

-- Everything starts out closed, whatever the defaults of the project this runs on.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from public, anon, authenticated, service_role;
-- Postgres lets everyone run a new function unless it is told not to for all schemas at once.
alter default privileges for role postgres revoke execute on functions from public;

-- Helpers that only other functions use. The API does not serve this schema.
create schema private;
revoke all on schema private from public;

-- Values --------------------------------------------------------------------------------------

create type public.intent as enum ('has_project', 'looking', 'both');
-- In the order people go through them. The next step is the next value.
create type public.onboarding_step as enum ('about', 'skills', 'interests', 'intent');
create type public.project_stage as enum ('idea', 'in_progress', 'prototype', 'launched');
create type public.project_status as enum ('open', 'paused', 'closed');
create type public.swipe_direction as enum ('like', 'pass');
create type public.invite_status as enum ('pending', 'accepted', 'declined', 'cancelled');
create type public.report_reason as enum (
  'harassment', 'spam', 'fake_profile', 'inappropriate_content', 'under_18', 'other'
);

-- Checks --------------------------------------------------------------------------------------

-- One line of text that is not blank, already tidied by the app.
create function private.is_line(value text, max_length integer)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select value = btrim(value) and value !~ '[\n\r]' and char_length(value) between 1 and max_length
$$;

-- The same rule as parseHttpsUrl: https, a real host name, and no user name or password in it.
create function private.is_link(value text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select char_length(value) <= 200
    and value ~* '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9](:[0-9]{1,5})?([/?#][^[:space:]<>"]*)?$'
$$;

create function private.are_links(links text[], max_count integer)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select cardinality(links) <= max_count
    and coalesce((select bool_and(link is not null and private.is_link(link)) from unnest(links) as link), true)
$$;

-- "Montréal", "montréal " and "MONTRÉAL" are the same place. Null when there is nothing to compare.
create function private.place_key(place text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select nullif(lower(btrim(regexp_replace(place, '\s+', ' ', 'g'))), '')
$$;

-- Lists ---------------------------------------------------------------------------------------

-- The same lists as in src/domain/skills.ts. A database test compares them.
create table public.skills (
  id text primary key,
  label text not null unique,
  area text not null
);

create table public.interests (
  id text primary key,
  label text not null unique
);

insert into public.skills (id, label, area) values
  ('web', 'Web', 'software'),
  ('mobile', 'Mobile apps', 'software'),
  ('backend', 'Backend', 'software'),
  ('game-dev', 'Game dev', 'software'),
  ('data-analysis', 'Data analysis', 'data'),
  ('machine-learning', 'Machine learning', 'data'),
  ('user-research', 'User research', 'data'),
  ('circuit-design', 'Circuit design', 'electronics'),
  ('pcb-design', 'PCB design', 'electronics'),
  ('soldering', 'Soldering', 'electronics'),
  ('firmware', 'Firmware', 'embedded'),
  ('robotics', 'Robotics', 'embedded'),
  ('sensors', 'Sensors', 'embedded'),
  ('cad', 'CAD', 'mechanical'),
  ('mechanical-design', 'Mechanical design', 'mechanical'),
  ('3d-printing', '3D printing', 'mechanical'),
  ('machining', 'Machining', 'fabrication'),
  ('welding', 'Welding', 'fabrication'),
  ('woodworking', 'Woodworking', 'fabrication'),
  ('sewing', 'Sewing', 'fabrication'),
  ('ui-design', 'UI design', 'design'),
  ('graphic-design', 'Graphic design', 'design'),
  ('product-design', 'Product design', 'design'),
  ('illustration', 'Illustration', 'design'),
  ('copywriting', 'Copywriting', 'writing'),
  ('technical-writing', 'Technical writing', 'writing'),
  ('translation', 'Translation', 'writing'),
  ('marketing', 'Marketing', 'marketing'),
  ('social-media', 'Social media', 'marketing'),
  ('events', 'Events', 'marketing'),
  ('project-management', 'Project management', 'planning'),
  ('fundraising', 'Fundraising', 'planning'),
  ('accounting', 'Accounting', 'planning'),
  ('photography', 'Photography', 'media'),
  ('video-editing', 'Video editing', 'media'),
  ('music', 'Music', 'audio'),
  ('sound-design', 'Sound design', 'audio');

insert into public.interests (id, label) values
  ('accessibility', 'Accessibility'),
  ('art', 'Art'),
  ('books', 'Books'),
  ('climate', 'Climate'),
  ('cycling', 'Cycling'),
  ('drones', 'Drones'),
  ('education', 'Education'),
  ('fashion', 'Fashion'),
  ('film', 'Film'),
  ('food', 'Food'),
  ('games', 'Games'),
  ('gardening', 'Gardening'),
  ('health', 'Health'),
  ('home-automation', 'Home automation'),
  ('local-community', 'Local community'),
  ('music-making', 'Making music'),
  ('open-source', 'Open source'),
  ('outdoors', 'Outdoors'),
  ('repair', 'Repair'),
  ('retro-tech', 'Retro tech'),
  ('robots', 'Robots'),
  ('space', 'Space'),
  ('sport', 'Sport'),
  ('transport', 'Transport');

-- People --------------------------------------------------------------------------------------

-- There is no email address here on purpose. It stays in auth.users, which the API does not serve.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (name = '' or private.is_line(name, 50)),
  -- Where the picture is in the images bucket. The app turns it into an address.
  photo_path text,
  bio text not null default '' check (bio = '' or private.is_line(bio, 160)),
  school text check (private.is_line(school, 80)),
  city text not null default '' check (city = '' or private.is_line(city, 60)),
  skills text[] not null default '{}' check (cardinality(skills) <= 10),
  interests text[] not null default '{}' check (cardinality(interests) <= 8),
  hours_per_week smallint not null default 5 check (hours_per_week between 1 and 60),
  github_url text check (github_url ~* '^https://github\.com/[a-z0-9][a-z0-9-]{0,38}$'),
  portfolio_urls text[] not null default '{}' check (private.are_links(portfolio_urls, 4)),
  intent public.intent not null default 'looking',
  -- The step to resume at, or null once onboarding is finished.
  onboarding_step public.onboarding_step default 'about',
  adult_confirmed_at timestamptz not null,
  created_at timestamptz not null default now(),
  city_key text generated always as (private.place_key(city)) stored,
  school_key text generated always as (private.place_key(school)) stored,
  -- Nobody with an empty profile is ever shown to anyone.
  constraint finished_profiles_are_filled_in check (
    onboarding_step is not null
    or (
      name <> '' and bio <> '' and city <> ''
      and cardinality(skills) > 0 and cardinality(interests) > 0
    )
  )
);

-- A list column cannot have a foreign key, so this does the same job.
create function private.check_profile_lists()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.skills s where s.id = any (new.skills)) <> cardinality(new.skills)
    or (select count(*) from public.interests i where i.id = any (new.interests)) <> cardinality(new.interests)
  then
    raise exception 'invalid' using detail = 'Unknown or repeated skill or interest.';
  end if;
  return new;
end;
$$;

create trigger check_profile_lists
  before insert or update of skills, interests on public.profiles
  for each row execute function private.check_profile_lists();

-- Projects ------------------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (private.is_line(title, 60)),
  pitch text not null check (private.is_line(pitch, 120)),
  description text not null default '' check (char_length(description) <= 2000),
  cover_path text,
  stage public.project_stage not null,
  status public.project_status not null default 'open',
  is_remote boolean not null,
  city text check (private.is_line(city, 60)),
  school text check (private.is_line(school, 80)),
  links text[] not null default '{}' check (private.are_links(links, 5)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  city_key text generated always as (private.place_key(city)) stored,
  school_key text generated always as (private.place_key(school)) stored,
  constraint only_remote_projects_have_no_city check (is_remote = (city is null))
);
create index on public.projects (owner_id);

create table public.project_roles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  skill_id text not null references public.skills (id),
  spots smallint not null check (spots between 1 and 9),
  position smallint not null,
  -- Checked at the end of a statement, so two roles can swap skills in one update.
  unique (project_id, skill_id) deferrable initially immediate,
  -- Lets other tables point at a role and be sure it belongs to the same project.
  unique (project_id, id)
);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  person_id uuid not null references public.profiles (id) on delete cascade,
  -- The role this person fills. Only the owner has none.
  role_id uuid,
  joined_at timestamptz not null default now(),
  primary key (project_id, person_id),
  -- Refuses to delete a role while someone on the team has it.
  foreign key (project_id, role_id) references public.project_roles (project_id, id)
);
create index on public.project_members (person_id);
create index on public.project_members (role_id);
create unique index one_owner_per_team on public.project_members (project_id) where role_id is null;

-- Swipes and matches --------------------------------------------------------------------------

create table public.swipes (
  -- Also the order they were made in, which decides what "undo my last swipe" means.
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  -- Null when neither of the two has a project.
  project_id uuid references public.projects (id) on delete cascade,
  direction public.swipe_direction not null,
  created_at timestamptz not null default now(),
  check (actor_id <> target_id),
  unique nulls not distinct (actor_id, target_id, project_id)
);
create index on public.swipes (target_id);
create index on public.swipes (project_id);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  -- The smaller id always comes first, so a pair can only be written one way.
  person_a uuid not null references public.profiles (id) on delete cascade,
  person_b uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Set when either person unmatches or blocks. The row stays, so the two never match on this again.
  ended_at timestamptz,
  check (person_a < person_b),
  unique nulls not distinct (person_a, person_b, project_id)
);
create index on public.matches (person_b);
create index on public.matches (project_id);

-- Chats ---------------------------------------------------------------------------------------

-- Every match has a chat, and every project has one for its team.
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  match_id uuid unique references public.matches (id) on delete cascade,
  project_id uuid unique references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(match_id, project_id) = 1)
);

create table public.messages (
  -- Made on the device that sends it, so a retry can never post twice.
  id uuid primary key,
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (body ~ '\S' and char_length(body) <= 2000),
  created_at timestamptz(3) not null,
  -- No two messages in a chat share a time, so paging by time never skips or repeats one.
  unique (chat_id, created_at)
);
create index on public.messages (sender_id);

create table public.chat_reads (
  chat_id uuid not null references public.chats (id) on delete cascade,
  person_id uuid not null references public.profiles (id) on delete cascade,
  -- The time of the newest message this person has seen.
  read_at timestamptz not null,
  primary key (chat_id, person_id)
);
create index on public.chat_reads (person_id);

-- Invites -------------------------------------------------------------------------------------

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  -- Null once the role was deleted. The invite is cancelled by then.
  role_id uuid,
  match_id uuid not null references public.matches (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  status public.invite_status not null default 'pending',
  created_at timestamptz not null default now(),
  foreign key (project_id, role_id) references public.project_roles (project_id, id)
    on delete set null (role_id),
  check (role_id is not null or status <> 'pending')
);
create unique index one_waiting_invite_per_person on public.invites (project_id, to_id)
  where status = 'pending';
create index on public.invites (project_id, role_id);
create index on public.invites (match_id);
create index on public.invites (from_id);
create index on public.invites (to_id);

-- Safety --------------------------------------------------------------------------------------

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index on public.blocks (blocked_id);

-- Read by the people who run Buildify, in the dashboard. The app can only add to it.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  -- Kept without a name when the reporter leaves, so leaving does not withdraw a report.
  reporter_id uuid references public.profiles (id) on delete set null,
  person_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  message_id uuid references public.messages (id) on delete set null,
  reason public.report_reason not null,
  details text not null default '' check (char_length(details) <= 1000),
  created_at timestamptz not null default now()
);
create index on public.reports (reporter_id);
create index on public.reports (person_id);
create index on public.reports (project_id);
create index on public.reports (message_id);

-- Row-level security --------------------------------------------------------------------------

alter table public.skills enable row level security;
alter table public.interests enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_roles enable row level security;
alter table public.project_members enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.chat_reads enable row level security;
alter table public.invites enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
