import type { Store } from '@/api/demo/store';

import { database } from './local-supabase';

/**
 * Copies the demo's tables into the database, so both can be asked the same questions about the same
 * data. Ids have to be uuids. Chats, messages and invites are left out.
 */
export async function loadStore(store: Store): Promise<void> {
  const connection = await database.connect();
  const insert = (text: string, rows: object[]) => connection.query(text, [JSON.stringify(rows)]);
  try {
    await connection.query('begin');
    await insert(
      `insert into auth.users (id, email, raw_user_meta_data)
       select id, email, '{"is_adult": true}'
       from jsonb_to_recordset($1) as row (id uuid, email text)`,
      store.users,
    );
    await insert(
      `update profiles set
         name = row.name, bio = row.bio, school = row.school, city = row.city,
         skills = row.skills, interests = row.interests, intent = row.intent,
         onboarding_step = row."onboardingStep", created_at = row."createdAt"
       from jsonb_to_recordset($1) as row (
         id uuid, name text, bio text, school text, city text, skills text[], interests text[],
         intent intent, "onboardingStep" onboarding_step, "createdAt" timestamptz
       )
       where profiles.id = row.id`,
      store.profiles,
    );
    await insert(
      `insert into projects (
         id, owner_id, title, pitch, stage, status, is_remote, city, school, created_at
       )
       select id, "ownerId", title, pitch, stage, status, "isRemote", city, school, "createdAt"
       from jsonb_to_recordset($1) as row (
         id uuid, "ownerId" uuid, title text, pitch text, stage project_stage,
         status project_status, "isRemote" boolean, city text, school text, "createdAt" timestamptz
       )`,
      store.projects,
    );
    await insert(
      `insert into project_roles (id, project_id, skill_id, spots, position)
       select id, "projectId", skill, spots, position
       from jsonb_to_recordset($1) as row (
         id uuid, "projectId" uuid, skill text, spots int, position int
       )`,
      store.projects.flatMap(({ id, roles }) =>
        roles.map((role, position) => ({ ...role, projectId: id, position })),
      ),
    );
    await insert(
      `insert into project_members (project_id, person_id, role_id, joined_at)
       select "projectId", "personId", "roleId", "joinedAt"
       from jsonb_to_recordset($1) as row (
         "projectId" uuid, "personId" uuid, "roleId" uuid, "joinedAt" timestamptz
       )`,
      store.members,
    );
    await insert(
      `insert into swipes (actor_id, target_id, project_id, direction, created_at)
       select "actorId", "targetId", "projectId", direction, "createdAt"
       from jsonb_to_recordset($1) as row (
         "actorId" uuid, "targetId" uuid, "projectId" uuid, direction swipe_direction,
         "createdAt" timestamptz
       )`,
      store.swipes,
    );
    await insert(
      `insert into matches (id, person_a, person_b, project_id, created_at, ended_at)
       select id, (people ->> 0)::uuid, (people ->> 1)::uuid, "projectId", "createdAt", "endedAt"
       from jsonb_to_recordset($1) as row (
         id uuid, people jsonb, "projectId" uuid, "createdAt" timestamptz, "endedAt" timestamptz
       )`,
      store.matches,
    );
    await insert(
      `insert into blocks (blocker_id, blocked_id, created_at)
       select "blockerId", "blockedId", "createdAt"
       from jsonb_to_recordset($1) as row (
         "blockerId" uuid, "blockedId" uuid, "createdAt" timestamptz
       )`,
      store.blocks,
    );
    await connection.query('commit');
  } catch (error) {
    await connection.query('rollback');
    throw error;
  } finally {
    connection.release();
  }
}
