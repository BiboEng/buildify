import { errorCode } from '@/domain/errors';
import type {
  Chat,
  DeckCard,
  Invite,
  Message,
  MessagePage,
  MyProfile,
  MyProject,
  PersonSummary,
  Profile,
  ProjectDetail,
  SwipeResult,
} from '@/domain/types';

import type { Database } from './database.types';
import { databaseError } from './errors';
import type { Images } from './images';
import type { Client } from './platform';
import type { Sessions } from './session';

type Functions = Database['public']['Functions'];

/** A picture that was replaced and can be deleted now. */
interface Replaced {
  replacedImage: string | null;
}

/**
 * What each function answers with. The database builds its JSON in the shape of the app's types, and
 * the generated types only know that it is JSON. The database tests hold it to this list.
 */
interface Answers {
  answer_invite: undefined;
  block_person: undefined;
  blocked_people: PersonSummary[];
  cancel_invite: undefined;
  chat_messages: MessagePage;
  complete_onboarding_step: MyProfile & Replaced;
  create_project: ProjectDetail;
  deck_cards: DeckCard[];
  delete_account: undefined;
  get_chat: Chat;
  get_profile: Profile;
  get_project: ProjectDetail;
  invite: Invite;
  leave_project: undefined;
  mark_chat_read: undefined;
  mark_matches_seen: undefined;
  my_chats: Chat[];
  my_invites: Invite[];
  my_profile: MyProfile;
  my_projects: MyProject[];
  register_phone: undefined;
  remove_member: undefined;
  report_person: undefined;
  send_message: Message;
  set_project_status: undefined;
  swipe: SwipeResult;
  unblock_person: undefined;
  undo_swipe: undefined;
  unmatch: undefined;
  update_profile: MyProfile & Replaced;
  update_project: ProjectDetail & Replaced;
}

type Name = keyof Answers & keyof Functions;

/** Calls a database function as the person who is logged in. */
export type Call = <N extends Name>(name: N, args?: Functions[N]['Args']) => Promise<Answers[N]>;

export function createCall(client: Client, sessions: Sessions, images: Images): Call {
  const attempt = async <N extends Name>(name: N, args?: Functions[N]['Args']) => {
    const { data, error, status } = await client.rpc(name, args);
    if (error) throw databaseError(error, status);
    return images.withUrls(data) as Answers[N];
  };

  return async (name, args) => {
    await sessions.userId();
    try {
      return await attempt(name, args);
    } catch (error) {
      if (errorCode(error) !== 'signed_out') throw error;
      await sessions.renew();
      return attempt(name, args);
    }
  };
}
