import type { SkillId } from '@/domain/skills';
import type {
  InviteStatus,
  MyProfile,
  ProjectStage,
  ProjectStatus,
  ReportInput,
  SwipeDirection,
  Timestamp,
} from '@/domain/types';

/** The demo's tables. They match the real ones closely enough to follow the same rules. */

export interface UserRow {
  id: string;
  email: string;
  password: string;
  /** Sample people act on their own: they like back, reply and accept invites. */
  isSample: boolean;
}

export interface ProfileRow extends MyProfile {
  createdAt: Timestamp;
}

export interface RoleRow {
  id: string;
  skill: SkillId;
  spots: number;
}

export interface ProjectRow {
  id: string;
  ownerId: string;
  title: string;
  pitch: string;
  description: string;
  coverUrl: string | null;
  stage: ProjectStage;
  status: ProjectStatus;
  isRemote: boolean;
  city: string | null;
  school: string | null;
  links: string[];
  roles: RoleRow[];
  createdAt: Timestamp;
}

export interface MemberRow {
  projectId: string;
  personId: string;
  /** Null for the owner. */
  roleId: string | null;
  joinedAt: Timestamp;
}

export interface SwipeRow {
  actorId: string;
  targetId: string;
  projectId: string | null;
  direction: SwipeDirection;
  createdAt: Timestamp;
}

export interface MatchRow {
  id: string;
  people: [string, string];
  projectId: string | null;
  createdAt: Timestamp;
  /** Set when either person unmatches or blocks. */
  endedAt: Timestamp | null;
  /** The one who liked first, until they have seen that it became a match. */
  unseenBy: string | null;
}

export interface ChatRow {
  id: string;
  matchId: string | null;
  projectId: string | null;
  createdAt: Timestamp;
}

export interface MessageRow {
  id: string;
  chatId: string;
  senderId: string;
  body: string;
  createdAt: Timestamp;
}

export interface InviteRow {
  id: string;
  projectId: string;
  roleId: string;
  matchId: string;
  fromId: string;
  toId: string;
  status: InviteStatus;
  createdAt: Timestamp;
}

export interface Store {
  users: UserRow[];
  profiles: ProfileRow[];
  projects: ProjectRow[];
  members: MemberRow[];
  swipes: SwipeRow[];
  matches: MatchRow[];
  chats: ChatRow[];
  messages: MessageRow[];
  /** When each person last read each chat, keyed by `chatId:personId`. */
  reads: Map<string, Timestamp>;
  invites: InviteRow[];
  blocks: { blockerId: string; blockedId: string; createdAt: Timestamp }[];
  reports: (ReportInput & { reporterId: string; createdAt: Timestamp })[];
}

export function emptyStore(): Store {
  return {
    users: [],
    profiles: [],
    projects: [],
    members: [],
    swipes: [],
    matches: [],
    chats: [],
    messages: [],
    reads: new Map(),
    invites: [],
    blocks: [],
    reports: [],
  };
}
