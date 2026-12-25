import type { InterestId, SkillId } from './skills';

/** ISO 8601, always UTC. */
export type Timestamp = string;

export interface Session {
  userId: string;
  /** Only ever the signed-in person's own address. No other type in this file has an email. */
  email: string;
}

// People ---------------------------------------------------------------------

/** "I have a project", "I'm looking for one", or both. */
export type Intent = 'has_project' | 'looking' | 'both';

export interface PersonSummary {
  id: string;
  name: string;
  photoUrl: string | null;
}

export interface Profile extends PersonSummary {
  bio: string;
  school: string | null;
  city: string;
  skills: SkillId[];
  interests: InterestId[];
  hoursPerWeek: number;
  githubUrl: string | null;
  portfolioUrls: string[];
  intent: Intent;
}

export const ONBOARDING_STEPS = ['about', 'skills', 'interests', 'intent'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export interface MyProfile extends Profile {
  /** The step to resume at, or null once onboarding is finished. */
  onboardingStep: OnboardingStep | null;
  /** People who sign up with an email say so there. Everyone else is asked during onboarding. */
  hasConfirmedAge: boolean;
}

/** A picture chosen on this device that still has to be uploaded. */
export interface PickedImage {
  uri: string;
}

/**
 * Fields left out stay as they are. For the photo, `null` removes the current one.
 */
export interface ProfileChanges {
  name?: string;
  photo?: PickedImage | null;
  bio?: string;
  school?: string | null;
  city?: string;
  skills?: SkillId[];
  interests?: InterestId[];
  hoursPerWeek?: number;
  githubUrl?: string | null;
  portfolioUrls?: string[];
  intent?: Intent;
  /** Confirms being 18 or older. Cannot be taken back. */
  isAdult?: boolean;
}

// Projects -------------------------------------------------------------------

export const PROJECT_STAGES = ['idea', 'in_progress', 'prototype', 'launched'] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

/** Only open projects with an open role are shown in the deck. */
export type ProjectStatus = 'open' | 'paused' | 'closed';

export interface ProjectRole {
  id: string;
  skill: SkillId;
  /** How many people this role is for in total. */
  spots: number;
  /** How many of those spots are taken. */
  filled: number;
}

export interface ProjectSummary {
  id: string;
  ownerId: string;
  title: string;
  coverUrl: string | null;
}

export interface Project extends ProjectSummary {
  owner: PersonSummary;
  pitch: string;
  description: string;
  stage: ProjectStage;
  status: ProjectStatus;
  /** A remote project has no city. Every other project has one. */
  isRemote: boolean;
  city: string | null;
  school: string | null;
  links: string[];
  roles: ProjectRole[];
  createdAt: Timestamp;
}

export interface TeamMember {
  person: PersonSummary;
  isOwner: boolean;
  /** The role this person fills. The owner has none. */
  roleId: string | null;
  skill: SkillId | null;
  joinedAt: Timestamp;
}

export interface ProjectDetail extends Project {
  /** Owner first, then in the order people joined. */
  members: TeamMember[];
  /** The group chat, or null when you are not on the team. */
  teamChatId: string | null;
}

/** A project you own or have joined. */
export interface MyProject extends Project {
  isOwner: boolean;
  memberCount: number;
  teamChatId: string;
}

export interface RoleInput {
  /** Set when changing a role that already exists. */
  id?: string;
  skill: SkillId;
  spots: number;
}

export interface ProjectInput {
  title: string;
  pitch: string;
  description: string;
  /** Leave out to keep the current cover. `null` removes it. */
  cover?: PickedImage | null;
  stage: ProjectStage;
  isRemote: boolean;
  city: string | null;
  school: string | null;
  links: string[];
  roles: RoleInput[];
}

/** Starting a project with someone you matched without one. They still have to accept. */
export interface ProjectPartner {
  matchId: string;
  /** Has to be one of the skills in the new project's roles. */
  skill: SkillId;
}

// Deck -----------------------------------------------------------------------

export type DeckContext = { mode: 'looking' } | { mode: 'hiring'; projectId: string };

/** The real facts behind a card. The reasons on it are written from these and nothing else. */
export interface CardFacts {
  /** Skills the project still needs that the person has. */
  matchedSkills: SkillId[];
  /** Skills they have in areas you have none in. Only for two people without a project. */
  newSkills: SkillId[];
  /** Only for two people without a project. */
  sharedInterests: InterestId[];
  sameSchool: boolean;
  sameCity: boolean;
}

export interface ProjectCard {
  kind: 'project';
  project: Project;
  facts: CardFacts;
}

export interface PersonCard {
  kind: 'person';
  person: Profile;
  /** The project you are hiring for, or null when you are both looking. */
  projectId: string | null;
  facts: CardFacts;
}

export type DeckCard = ProjectCard | PersonCard;

export type SwipeDirection = 'like' | 'pass';

export interface SwipeTarget {
  /** The other person. For a project card this is the project's owner. */
  targetId: string;
  projectId: string | null;
}

export interface SwipeInput extends SwipeTarget {
  direction: SwipeDirection;
}

export interface SwipeResult {
  match: { id: string; chatId: string } | null;
}

// Chats ----------------------------------------------------------------------

export interface LastMessage {
  senderId: string;
  senderName: string;
  body: string;
  createdAt: Timestamp;
}

interface ChatBase {
  id: string;
  lastMessage: LastMessage | null;
  unreadCount: number;
  /** The last message, or when the chat opened if nobody has written yet. */
  lastActivityAt: Timestamp;
}

export interface DirectChat extends ChatBase {
  kind: 'direct';
  matchId: string;
  matchedAt: Timestamp;
  /** They liked you back while you were not looking, and you have not seen the match yet. */
  isNew: boolean;
  person: PersonSummary;
  /** What you matched on, or null when you matched without a project. */
  project: ProjectSummary | null;
}

export interface TeamChat extends ChatBase {
  kind: 'team';
  project: ProjectSummary;
  memberCount: number;
}

export type Chat = DirectChat | TeamChat;

export interface Message {
  /** Made on the device that sends it, so a retry can never post twice. */
  id: string;
  chatId: string;
  sender: PersonSummary;
  body: string;
  createdAt: Timestamp;
}

export interface MessagePage {
  /** Newest first. */
  messages: Message[];
  /** Pass back to get older messages. Null when there are none. */
  nextCursor: string | null;
}

// Invites --------------------------------------------------------------------

export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface Invite {
  id: string;
  chatId: string;
  project: ProjectSummary;
  roleId: string;
  skill: SkillId;
  from: PersonSummary;
  to: PersonSummary;
  status: InviteStatus;
  createdAt: Timestamp;
}

// Notifications --------------------------------------------------------------

/** After `off`, only the phone's own settings can turn them on again. */
export type NotificationState = 'on' | 'off' | 'not_asked';

/** What a notification can open. */
export type NotificationPath = '/matches' | `/chat/${string}`;

// Safety ---------------------------------------------------------------------

export const REPORT_REASONS = [
  'harassment',
  'spam',
  'fake_profile',
  'inappropriate_content',
  'under_18',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface ReportInput {
  personId: string;
  /** Set when the report is about a project and not only its owner. */
  projectId?: string;
  /** Set when the report is about one message. */
  messageId?: string;
  reason: ReportReason;
  details: string;
}
