import type { Api } from '@/api/contract';
import { ApiError, errorCode } from '@/domain/errors';
import type { PickedImage, ProfileChanges, ProjectInput } from '@/domain/types';
import { checkMessage, checkProfile, checkProject, type Checked } from '@/domain/validation';

import { createCall } from './database';
import { toApiError } from './errors';
import { Images } from './images';
import { Live } from './live';
import { Notifications } from './notifications';
import type { Client, Platform } from './platform';
import { Sessions } from './session';

/** The database checks everything again. Checking here first saves a round trip. */
function valid<Value>(checked: Checked<Value, string>): Value {
  if (!checked.ok) throw new ApiError('invalid');
  return checked.value;
}

/** Turns anything that goes wrong in a method into an `ApiError`. */
function guard<Methods extends object>(methods: Methods): Methods {
  const guarded = Object.entries(methods).map(([name, method]) => [
    name,
    async (...args: unknown[]) => {
      try {
        return await (method as (...args: unknown[]) => unknown)(...args);
      } catch (error) {
        throw toApiError(error);
      }
    },
  ]);
  return Object.fromEntries(guarded) as Methods;
}

/** The whole API on top of a Supabase client. Knows nothing about React Native or Expo. */
export function createApi(client: Client, platform: Platform): Api {
  const sessions = new Sessions(client, platform);
  const images = new Images(client, platform);
  const live = new Live(client, platform, sessions);
  const call = createCall(client, sessions, images);
  const notifications = new Notifications(platform, sessions, call);

  // Renewing the session in the background would wake the phone for nothing.
  platform.onActiveChange((isActive) => {
    void (isActive ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh());
  });

  /**
   * Uploads a newly picked picture, saves where it is, and deletes the one it replaces. `undefined`
   * leaves the picture alone and `null` takes it off, like in the forms.
   */
  const saveWithImage = async <Answer extends object>(
    image: PickedImage | null | undefined,
    save: (path: string | null | undefined) => Promise<Answer & { replacedImage?: string | null }>,
  ): Promise<Answer> => {
    const uploaded = image && (await images.upload(await sessions.userId(), image));
    try {
      const { replacedImage, ...answer } = await save(uploaded);
      if (replacedImage) images.discard(replacedImage);
      return answer as unknown as Answer;
    } catch (error) {
      // Without an answer it may have been saved after all, and then the picture is in use.
      const wasRefused = errorCode(error) !== 'offline' && errorCode(error) !== 'unknown';
      if (uploaded && wasRefused) images.discard(uploaded);
      throw error;
    }
  };

  const profileForm = (changes: ProfileChanges) => {
    const { photo, ...form } = valid(checkProfile(changes));
    return { photo, form };
  };

  const projectForm = (input: ProjectInput) => {
    const { cover, ...form } = valid(checkProject(input));
    return { cover, form: { ...form, roles: form.roles.map((role) => ({ ...role })) } };
  };

  return {
    mode: 'supabase',
    demoAccount: null,
    demoResetCode: null,
    connection: platform.connection,
    live,
    notifications: {
      ...guard({
        state: () => notifications.state(),
        turnOn: () => notifications.turnOn(),
      }),
      isAvailable: notifications.isAvailable,
      takeOffer: () => notifications.takeOffer(),
      onOpen: (listener) => notifications.onOpen(listener),
    },

    auth: {
      ...guard({
        getSession: async () => sessions.current(),
        signUp: (input) => sessions.signUp(input),
        logIn: (input) => sessions.logIn(input),
        logInWithGoogle: () => sessions.logInWithGoogle(),
        requestPasswordReset: (email) => sessions.requestPasswordReset(email),
        resetPassword: (input) => sessions.resetPassword(input),
        logOut: () => sessions.logOut(),
        deleteAccount: async () => {
          // Pictures first: once the account is gone, nobody is allowed to delete them.
          await images.removeAll(await sessions.userId());
          await call('delete_account');
          await sessions.logOut();
        },
      } satisfies Omit<Api['auth'], 'onChange' | 'hasGoogle'>),
      hasGoogle: platform.hasGoogle,
      onChange: (listener) => sessions.onChange(listener),
    },

    profiles: guard({
      me: () => call('my_profile'),
      get: (personId) => call('get_profile', { p_person_id: personId }),
      update: (changes) => {
        const { photo, form } = profileForm(changes);
        return saveWithImage(photo, (photoPath) =>
          call('update_profile', { p_changes: { ...form, photoPath } }),
        );
      },
      completeStep: (step, changes) => {
        const { photo, form } = profileForm(changes);
        return saveWithImage(photo, (photoPath) =>
          call('complete_onboarding_step', {
            p_step: step,
            p_changes: { ...form, photoPath },
          }),
        );
      },
    } satisfies Api['profiles']),

    projects: guard({
      mine: () => call('my_projects'),
      get: (projectId) => call('get_project', { p_project_id: projectId }),
      create: (input, partner) => {
        const { cover, form } = projectForm(input);
        return saveWithImage(cover, (coverPath) =>
          call('create_project', {
            p_input: { ...form, coverPath },
            p_match_id: partner?.matchId,
            p_partner_skill: partner?.skill,
          }),
        );
      },
      update: (projectId, input) => {
        const { cover, form } = projectForm(input);
        return saveWithImage(cover, (coverPath) =>
          call('update_project', { p_project_id: projectId, p_input: { ...form, coverPath } }),
        );
      },
      setStatus: async (projectId, status) => {
        await call('set_project_status', { p_project_id: projectId, p_status: status });
      },
    } satisfies Api['projects']),

    deck: guard({
      cards: (context) =>
        call('deck_cards', context.mode === 'hiring' ? { p_project_id: context.projectId } : {}),
      swipe: ({ targetId, projectId, direction }) =>
        call('swipe', {
          p_target_id: targetId,
          p_project_id: projectId ?? undefined,
          p_direction: direction,
        }),
      undo: async ({ targetId, projectId }) => {
        await call('undo_swipe', { p_target_id: targetId, p_project_id: projectId ?? undefined });
      },
    } satisfies Api['deck']),

    chats: guard({
      list: () => call('my_chats'),
      get: (chatId) => call('get_chat', { p_chat_id: chatId }),
      messages: (chatId, cursor) =>
        call('chat_messages', { p_chat_id: chatId, p_before: cursor ?? undefined }),
      send: async ({ id, chatId, body }) =>
        call('send_message', { p_id: id, p_chat_id: chatId, p_body: valid(checkMessage(body)) }),
      markRead: async (chatId) => {
        await call('mark_chat_read', { p_chat_id: chatId });
      },
      markMatchesSeen: async (matchIds) => {
        await call('mark_matches_seen', { p_match_ids: matchIds });
      },
    } satisfies Api['chats']),

    teams: guard({
      invites: () => call('my_invites'),
      invite: ({ matchId, roleId }) => call('invite', { p_match_id: matchId, p_role_id: roleId }),
      answer: async (inviteId, accept) => {
        await call('answer_invite', { p_invite_id: inviteId, p_accept: accept });
      },
      cancel: async (inviteId) => {
        await call('cancel_invite', { p_invite_id: inviteId });
      },
      leave: async (projectId) => {
        await call('leave_project', { p_project_id: projectId });
      },
      remove: async (projectId, personId) => {
        await call('remove_member', { p_project_id: projectId, p_person_id: personId });
      },
    } satisfies Api['teams']),

    safety: guard({
      unmatch: async (matchId) => {
        await call('unmatch', { p_match_id: matchId });
      },
      block: async (personId) => {
        await call('block_person', { p_person_id: personId });
      },
      unblock: async (personId) => {
        await call('unblock_person', { p_person_id: personId });
      },
      blocked: () => call('blocked_people'),
      report: async ({ personId, projectId, messageId, reason, details }) => {
        await call('report_person', {
          p_person_id: personId,
          p_project_id: projectId,
          p_message_id: messageId,
          p_reason: reason,
          p_details: details,
        });
      },
    } satisfies Api['safety']),
  };
}
