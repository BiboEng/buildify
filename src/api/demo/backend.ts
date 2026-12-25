import type { LiveEvent } from '@/api/contract';
import { ApiError } from '@/domain/errors';
import {
  openSkills,
  PASS_RETURNS_AFTER_DAYS,
  peopleFacts,
  projectFacts,
  rankScore,
} from '@/domain/ranking';
import type {
  Chat,
  DeckCard,
  DeckContext,
  Invite,
  Message,
  MessagePage,
  MyProfile,
  MyProject,
  OnboardingStep,
  PersonSummary,
  Profile,
  ProfileChanges,
  Project,
  ProjectDetail,
  ProjectInput,
  ProjectPartner,
  ProjectStatus,
  ProjectSummary,
  ReportInput,
  SwipeInput,
  SwipeResult,
  SwipeTarget,
  Timestamp,
} from '@/domain/types';
import { ONBOARDING_STEPS } from '@/domain/types';
import {
  checkMessage,
  checkProfile,
  checkProject,
  LIMITS,
  type Credentials,
  type PasswordReset,
} from '@/domain/validation';

import type {
  ChatRow,
  InviteRow,
  MatchRow,
  MemberRow,
  ProfileRow,
  ProjectRow,
  Store,
  UserRow,
} from './store';

export const MESSAGES_PER_PAGE = 30;
export const DEMO_RESET_CODE = '123456';
const CARDS_PER_DECK = 30;
const DAY = 24 * 60 * 60 * 1000;

/** Things a person did that the sample people may react to. */
export type Activity =
  | { type: 'ready'; personId: string }
  | { type: 'project_open'; projectId: string }
  | { type: 'matched'; matchId: string }
  | { type: 'messaged'; chatId: string; senderId: string }
  | { type: 'invited'; inviteId: string };

interface Options {
  store: Store;
  now: () => number;
  newId: () => string;
}

/**
 * An in-memory backend with the same rules as the database. Every method takes the person doing
 * it first, so the sample people follow the same rules as the person holding the phone.
 */
export class DemoBackend {
  readonly store: Store;
  onEvent: (personId: string, event: LiveEvent) => void = () => {};
  onActivity: (activity: Activity) => void = () => {};

  private readonly now: () => number;
  private readonly newId: () => string;
  private lastTime = 0;

  constructor({ store, now, newId }: Options) {
    this.store = store;
    this.now = now;
    this.newId = newId;
  }

  // Shared helpers ------------------------------------------------------------

  /** Always later than the one before it, so sorting by time is never a tie. */
  private timestamp(): Timestamp {
    this.lastTime = Math.max(this.now(), this.lastTime + 1);
    return new Date(this.lastTime).toISOString();
  }

  private notify(people: Iterable<string>, event: LiveEvent): void {
    for (const personId of new Set(people)) this.onEvent(personId, event);
  }

  isSample(personId: string): boolean {
    return this.store.users.find((user) => user.id === personId)?.isSample ?? false;
  }

  profileRow(personId: string): ProfileRow {
    const row = this.store.profiles.find((profile) => profile.id === personId);
    if (!row) throw new ApiError('not_found');
    return row;
  }

  private projectRow(projectId: string): ProjectRow {
    const row = this.store.projects.find((project) => project.id === projectId);
    if (!row) throw new ApiError('not_found');
    return row;
  }

  /** Only people who have finished onboarding can be seen, swipe or start projects. */
  private readyProfile(personId: string): ProfileRow {
    const row = this.profileRow(personId);
    if (row.onboardingStep !== null) throw new ApiError('not_allowed');
    return row;
  }

  private ownedProject(personId: string, projectId: string): ProjectRow {
    const row = this.projectRow(projectId);
    if (row.ownerId !== personId) throw new ApiError('not_allowed');
    return row;
  }

  private isBlocked(a: string, b: string): boolean {
    return this.store.blocks.some(
      ({ blockerId, blockedId }) =>
        (blockerId === a && blockedId === b) || (blockerId === b && blockedId === a),
    );
  }

  private membersOf(projectId: string): MemberRow[] {
    return this.store.members.filter((member) => member.projectId === projectId);
  }

  private isMember(personId: string, projectId: string): boolean {
    return this.membersOf(projectId).some((member) => member.personId === personId);
  }

  private memberIds(projectId: string): string[] {
    return this.membersOf(projectId).map((member) => member.personId);
  }

  private findMatch(a: string, b: string, projectId: string | null): MatchRow | undefined {
    return this.store.matches.find(
      (match) =>
        match.people.includes(a) && match.people.includes(b) && match.projectId === projectId,
    );
  }

  private activeMatch(personId: string, matchId: string): MatchRow {
    const match = this.store.matches.find((row) => row.id === matchId);
    if (!match || match.endedAt || !match.people.includes(personId)) {
      throw new ApiError('not_found');
    }
    return match;
  }

  private otherPerson(match: MatchRow, personId: string): string {
    return match.people[0] === personId ? match.people[1] : match.people[0];
  }

  // Views ----------------------------------------------------------------------

  private toSummary(personId: string): PersonSummary {
    const { id, name, photoUrl } = this.profileRow(personId);
    return { id, name, photoUrl };
  }

  private toProfile(row: ProfileRow): Profile {
    const { onboardingStep: _step, hasConfirmedAge: _age, createdAt: _createdAt, ...profile } = row;
    return structuredClone(profile);
  }

  private toMyProfile(row: ProfileRow): MyProfile {
    const { onboardingStep, hasConfirmedAge } = row;
    return { ...this.toProfile(row), onboardingStep, hasConfirmedAge };
  }

  private toProjectSummary(row: ProjectRow): ProjectSummary {
    return { id: row.id, ownerId: row.ownerId, title: row.title, coverUrl: row.coverUrl };
  }

  toProject(row: ProjectRow): Project {
    const members = this.membersOf(row.id);
    return {
      ...structuredClone(row),
      owner: this.toSummary(row.ownerId),
      roles: row.roles.map((role) => ({
        ...role,
        filled: members.filter((member) => member.roleId === role.id).length,
      })),
    };
  }

  private teamChat(projectId: string): ChatRow {
    const chat = this.store.chats.find((row) => row.projectId === projectId);
    if (!chat) throw new ApiError('not_found');
    return chat;
  }

  private toInvite(row: InviteRow): Invite {
    const project = this.projectRow(row.projectId);
    const role = project.roles.find((item) => item.id === row.roleId);
    const chat = this.store.chats.find((item) => item.matchId === row.matchId);
    if (!role || !chat) throw new ApiError('not_found');
    return {
      id: row.id,
      chatId: chat.id,
      project: this.toProjectSummary(project),
      roleId: role.id,
      skill: role.skill,
      from: this.toSummary(row.fromId),
      to: this.toSummary(row.toId),
      status: row.status,
      createdAt: row.createdAt,
    };
  }

  // Account --------------------------------------------------------------------

  signUp(
    { email, password }: Credentials,
    { isSample = false, hasConfirmedAge = true } = {},
  ): UserRow {
    if (this.store.users.some((user) => user.email === email)) throw new ApiError('email_taken');
    const user: UserRow = { id: this.newId(), email, password, isSample };
    this.store.users.push(user);
    this.store.profiles.push({
      id: user.id,
      name: '',
      photoUrl: null,
      bio: '',
      school: null,
      city: '',
      skills: [],
      interests: [],
      hoursPerWeek: 5,
      githubUrl: null,
      portfolioUrls: [],
      intent: 'looking',
      onboardingStep: ONBOARDING_STEPS[0],
      hasConfirmedAge,
      createdAt: this.timestamp(),
    });
    return user;
  }

  logIn({ email, password }: Credentials): UserRow {
    const user = this.store.users.find((row) => row.email === email && row.password === password);
    if (!user) throw new ApiError('wrong_password');
    return user;
  }

  /** Every phone has the same made-up Google account in the demo. It has no password. */
  logInWithGoogle(): UserRow {
    const email = 'alex@gmail.example';
    const user = this.store.users.find((row) => row.email === email);
    return user ?? this.signUp({ email, password: '' }, { hasConfirmedAge: false });
  }

  resetPassword({ email, code, password }: PasswordReset): UserRow {
    const user = this.store.users.find((row) => row.email === email && !row.isSample);
    if (!user || code !== DEMO_RESET_CODE) throw new ApiError('wrong_code');
    user.password = password;
    return user;
  }

  deleteAccount(me: string): void {
    const { store } = this;
    const affected = new Set<string>();

    for (const project of store.projects.filter((row) => row.ownerId === me)) {
      this.memberIds(project.id).forEach((id) => affected.add(id));
      this.deleteProject(project.id);
    }
    for (const member of store.members.filter((row) => row.personId === me)) {
      this.memberIds(member.projectId).forEach((id) => affected.add(id));
    }
    const matches = store.matches.filter((match) => match.people.includes(me));
    for (const match of matches) {
      affected.add(this.otherPerson(match, me));
      this.deleteChats((chat) => chat.matchId === match.id);
    }

    store.matches = store.matches.filter((match) => !match.people.includes(me));
    store.members = store.members.filter((row) => row.personId !== me);
    store.messages = store.messages.filter((row) => row.senderId !== me);
    store.swipes = store.swipes.filter((row) => row.actorId !== me && row.targetId !== me);
    store.invites = store.invites.filter((row) => row.fromId !== me && row.toId !== me);
    store.blocks = store.blocks.filter((row) => row.blockerId !== me && row.blockedId !== me);
    store.reports = store.reports.filter((row) => row.reporterId !== me);
    store.profiles = store.profiles.filter((row) => row.id !== me);
    store.users = store.users.filter((row) => row.id !== me);

    affected.delete(me);
    this.notify(affected, { type: 'chats' });
    this.notify(affected, { type: 'invites' });
  }

  private deleteChats(matches: (chat: ChatRow) => boolean): void {
    const { store } = this;
    const gone = new Set(store.chats.filter(matches).map((chat) => chat.id));
    store.chats = store.chats.filter((chat) => !gone.has(chat.id));
    store.messages = store.messages.filter((message) => !gone.has(message.chatId));
  }

  private deleteProject(projectId: string): void {
    const { store } = this;
    this.deleteChats((chat) => chat.projectId === projectId);
    for (const match of store.matches.filter((row) => row.projectId === projectId)) {
      this.deleteChats((chat) => chat.matchId === match.id);
    }
    store.matches = store.matches.filter((row) => row.projectId !== projectId);
    store.members = store.members.filter((row) => row.projectId !== projectId);
    store.invites = store.invites.filter((row) => row.projectId !== projectId);
    store.swipes = store.swipes.filter((row) => row.projectId !== projectId);
    store.projects = store.projects.filter((row) => row.id !== projectId);
  }

  // Profiles -------------------------------------------------------------------

  myProfile(me: string): MyProfile {
    return this.toMyProfile(this.profileRow(me));
  }

  profile(me: string, personId: string): Profile {
    const row = this.profileRow(personId);
    const isHidden = this.isBlocked(me, personId) || row.onboardingStep !== null;
    if (personId !== me && isHidden) throw new ApiError('not_found');
    return this.toProfile(row);
  }

  updateProfile(me: string, changes: ProfileChanges): MyProfile {
    const row = this.profileRow(me);
    const checked = checkProfile(changes);
    if (!checked.ok) throw new ApiError('invalid');

    const { photo, isAdult, ...fields } = checked.value;
    if (isAdult) row.hasConfirmedAge = true;
    Object.assign(row, fields);
    if (photo !== undefined) row.photoUrl = photo?.uri ?? null;
    if (row.onboardingStep === null) this.onActivity({ type: 'ready', personId: me });
    return this.toMyProfile(row);
  }

  completeStep(me: string, step: OnboardingStep, changes: ProfileChanges): MyProfile {
    const row = this.profileRow(me);
    // Going back to change an earlier step never loses the progress already made.
    const isCurrent = row.onboardingStep === step;
    if (!row.hasConfirmedAge && !changes.isAdult) throw new ApiError('invalid');
    const next = isCurrent
      ? (ONBOARDING_STEPS[ONBOARDING_STEPS.indexOf(step) + 1] ?? null)
      : row.onboardingStep;
    if (isCurrent && next === null) {
      const { name, bio, city, skills, interests } = { ...row, ...changes };
      const isComplete = name && bio && city && skills.length > 0 && interests.length > 0;
      if (!isComplete) throw new ApiError('invalid');
    }

    this.updateProfile(me, changes);
    row.onboardingStep = next;
    if (isCurrent && next === null) this.onActivity({ type: 'ready', personId: me });
    return this.toMyProfile(row);
  }

  // Projects -------------------------------------------------------------------

  myProjects(me: string): MyProject[] {
    const newestFirst = (a: Project, b: Project) => b.createdAt.localeCompare(a.createdAt);
    const mine = this.store.projects
      .filter((row) => this.isMember(me, row.id))
      .map((row) => ({
        ...this.toProject(row),
        isOwner: row.ownerId === me,
        memberCount: this.membersOf(row.id).length,
        teamChatId: this.teamChat(row.id).id,
      }))
      .sort(newestFirst);
    return [...mine.filter((row) => row.isOwner), ...mine.filter((row) => !row.isOwner)];
  }

  project(me: string, projectId: string): ProjectDetail {
    const row = this.projectRow(projectId);
    const isMember = this.isMember(me, projectId);
    const hasMatched = this.store.matches.some(
      (match) => match.projectId === projectId && match.people.includes(me) && !match.endedAt,
    );
    const isInvited = this.store.invites.some(
      (invite) =>
        invite.projectId === projectId && invite.toId === me && invite.status === 'pending',
    );
    const isVisible = row.status === 'open' || isMember || hasMatched || isInvited;
    if (!isVisible || this.isBlocked(me, row.ownerId)) throw new ApiError('not_found');

    return {
      ...this.toProject(row),
      members: this.membersOf(projectId)
        .filter((member) => !this.isBlocked(me, member.personId))
        .map((member) => ({
          person: this.toSummary(member.personId),
          isOwner: member.personId === row.ownerId,
          roleId: member.roleId,
          skill: row.roles.find((role) => role.id === member.roleId)?.skill ?? null,
          joinedAt: member.joinedAt,
        }))
        .sort(
          (a, b) => Number(b.isOwner) - Number(a.isOwner) || a.joinedAt.localeCompare(b.joinedAt),
        ),
      teamChatId: isMember ? this.teamChat(projectId).id : null,
    };
  }

  createProject(me: string, input: ProjectInput, partner?: ProjectPartner): ProjectDetail {
    this.readyProfile(me);
    const checked = checkProject(input);
    if (!checked.ok) throw new ApiError('invalid');
    const { cover, roles, ...fields } = checked.value;

    const match = partner && this.activeMatch(me, partner.matchId);
    if (match?.projectId) throw new ApiError('invalid');
    if (partner && !roles.some((role) => role.skill === partner.skill)) {
      throw new ApiError('invalid');
    }

    const createdAt = this.timestamp();
    const row: ProjectRow = {
      ...fields,
      id: this.newId(),
      ownerId: me,
      coverUrl: cover?.uri ?? null,
      status: 'open',
      roles: roles.map(({ skill, spots }) => ({ id: this.newId(), skill, spots })),
      createdAt,
    };
    this.store.projects.push(row);
    this.store.members.push({ projectId: row.id, personId: me, roleId: null, joinedAt: createdAt });
    this.store.chats.push({ id: this.newId(), matchId: null, projectId: row.id, createdAt });

    if (partner) {
      const role = row.roles.find((item) => item.skill === partner.skill);
      if (role) this.invite(me, { matchId: partner.matchId, roleId: role.id });
    }
    this.notify([me], { type: 'chats' });
    this.onActivity({ type: 'project_open', projectId: row.id });
    return this.project(me, row.id);
  }

  updateProject(me: string, projectId: string, input: ProjectInput): ProjectDetail {
    const row = this.ownedProject(me, projectId);
    const checked = checkProject(input);
    if (!checked.ok) throw new ApiError('invalid');
    const { cover, roles, ...fields } = checked.value;

    for (const { id, skill, spots } of row.roles) {
      const filled = this.membersOf(projectId).filter((member) => member.roleId === id).length;
      const next = roles.find((role) => role.id === id);
      if (filled > 0 && (!next || next.skill !== skill || next.spots < filled)) {
        throw new ApiError('role_in_use');
      }
      if (spots < filled) throw new ApiError('role_in_use');
    }

    const kept = new Set(row.roles.map((role) => role.id));
    const nextRoles = roles.map(({ id, skill, spots }) => ({
      id: id && kept.has(id) ? id : this.newId(),
      skill,
      spots,
    }));
    this.cancelInvites(
      (invite) =>
        invite.projectId === projectId && !nextRoles.some((role) => role.id === invite.roleId),
    );
    Object.assign(row, fields, { roles: nextRoles });
    if (cover !== undefined) row.coverUrl = cover?.uri ?? null;
    // Fewer spots can fill a role, and then nobody can accept an invite to it any more.
    this.cancelInvites(
      (invite) => invite.projectId === projectId && this.openSpots(row, invite.roleId) < 1,
    );

    this.notify(this.memberIds(projectId), { type: 'project', projectId });
    if (row.status === 'open') this.onActivity({ type: 'project_open', projectId });
    return this.project(me, projectId);
  }

  setProjectStatus(me: string, projectId: string, status: ProjectStatus): void {
    const row = this.ownedProject(me, projectId);
    row.status = status;
    if (status === 'closed') this.cancelInvites((invite) => invite.projectId === projectId);
    this.notify(this.memberIds(projectId), { type: 'project', projectId });
  }

  // Deck -----------------------------------------------------------------------

  private canStillSee(me: string, targetId: string, projectId: string | null): boolean {
    if (me === targetId || this.isBlocked(me, targetId)) return false;
    if (this.findMatch(me, targetId, projectId)) return false;

    const swipe = this.store.swipes.find(
      (row) => row.actorId === me && row.targetId === targetId && row.projectId === projectId,
    );
    if (!swipe) return true;
    const age = this.now() - Date.parse(swipe.createdAt);
    return swipe.direction === 'pass' && age >= PASS_RETURNS_AFTER_DAYS * DAY;
  }

  private likedMe(me: string, personId: string, projectId: string | null): boolean {
    return this.store.swipes.some(
      (row) =>
        row.actorId === personId &&
        row.targetId === me &&
        row.projectId === projectId &&
        row.direction === 'like',
    );
  }

  private peopleLooking(): ProfileRow[] {
    return this.store.profiles.filter(
      (row) => row.onboardingStep === null && row.intent !== 'has_project',
    );
  }

  private isHiring(row: ProjectRow): boolean {
    return row.status === 'open' && openSkills(this.toProject(row)).length > 0;
  }

  deck(me: string, context: DeckContext): DeckCard[] {
    const viewer = this.readyProfile(me);
    const ranked: { card: DeckCard; score: number; createdAt: Timestamp }[] = [];

    if (context.mode === 'hiring') {
      const row = this.ownedProject(me, context.projectId);
      if (!this.isHiring(row)) return [];
      const project = this.toProject(row);
      for (const person of this.peopleLooking()) {
        if (!this.canStillSee(me, person.id, row.id) || this.isMember(person.id, row.id)) continue;
        const facts = projectFacts(person, project);
        ranked.push({
          card: { kind: 'person', person: this.toProfile(person), projectId: row.id, facts },
          score: rankScore(facts, {
            isRemote: project.isRemote,
            likedYou: this.likedMe(me, person.id, row.id),
          }),
          createdAt: person.createdAt,
        });
      }
    } else {
      for (const row of this.store.projects) {
        if (!this.isHiring(row) || !this.canStillSee(me, row.ownerId, row.id)) continue;
        if (this.isMember(me, row.id)) continue;
        const project = this.toProject(row);
        const facts = projectFacts(viewer, project);
        ranked.push({
          card: { kind: 'project', project, facts },
          score: rankScore(facts, {
            isRemote: project.isRemote,
            likedYou: this.likedMe(me, row.ownerId, row.id),
          }),
          createdAt: row.createdAt,
        });
      }
      for (const person of this.peopleLooking()) {
        if (!this.canStillSee(me, person.id, null)) continue;
        const facts = peopleFacts(viewer, person);
        ranked.push({
          card: { kind: 'person', person: this.toProfile(person), projectId: null, facts },
          score: rankScore(facts, { likedYou: this.likedMe(me, person.id, null) }),
          createdAt: person.createdAt,
        });
      }
    }

    return ranked
      .sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt))
      .slice(0, CARDS_PER_DECK)
      .map(({ card }) => card);
  }

  swipe(me: string, { targetId, projectId, direction }: SwipeInput): SwipeResult {
    this.readyProfile(me);
    if (targetId === me) throw new ApiError('invalid');
    const target = this.profileRow(targetId);
    if (this.isBlocked(me, targetId) || target.onboardingStep !== null) {
      throw new ApiError('not_found');
    }
    if (projectId) {
      const project = this.projectRow(projectId);
      if (project.ownerId !== me && project.ownerId !== targetId) {
        throw new ApiError('not_allowed');
      }
      if (direction === 'like' && !this.isHiring(project)) throw new ApiError('project_not_open');
    }

    const existing = this.findMatch(me, targetId, projectId);
    if (existing) return { match: null };

    const createdAt = this.timestamp();
    this.store.swipes = this.store.swipes.filter(
      (row) => row.actorId !== me || row.targetId !== targetId || row.projectId !== projectId,
    );
    this.store.swipes.push({ actorId: me, targetId, projectId, direction, createdAt });
    if (direction === 'pass' || !this.likedMe(me, targetId, projectId)) return { match: null };

    const people: [string, string] = me < targetId ? [me, targetId] : [targetId, me];
    const match: MatchRow = {
      id: this.newId(),
      people,
      projectId,
      createdAt,
      endedAt: null,
      unseenBy: targetId,
    };
    const chat: ChatRow = { id: this.newId(), matchId: match.id, projectId: null, createdAt };
    this.store.matches.push(match);
    this.store.chats.push(chat);
    this.notify(people, { type: 'chats' });
    this.onActivity({ type: 'matched', matchId: match.id });
    return { match: { id: match.id, chatId: chat.id } };
  }

  undoSwipe(me: string, { targetId, projectId }: SwipeTarget): void {
    const last = this.store.swipes
      .filter((row) => row.actorId === me)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const isLast = last?.targetId === targetId && last.projectId === projectId;
    if (!isLast || this.findMatch(me, targetId, projectId)) throw new ApiError('cannot_undo');
    this.store.swipes = this.store.swipes.filter((row) => row !== last);
  }

  // Chats ----------------------------------------------------------------------

  /** The people who can read a chat right now. */
  private chatPeople(chat: ChatRow): string[] {
    if (chat.projectId) return this.memberIds(chat.projectId);
    const match = this.store.matches.find((row) => row.id === chat.matchId);
    return match && !match.endedAt ? match.people : [];
  }

  private openChat(me: string, chatId: string): ChatRow {
    const chat = this.store.chats.find((row) => row.id === chatId);
    if (!chat || !this.chatPeople(chat).includes(me)) throw new ApiError('not_found');
    return chat;
  }

  /** Oldest first, without anything written by someone you blocked or who blocked you. */
  private readableMessages(me: string, chatId: string) {
    return this.store.messages
      .filter((row) => row.chatId === chatId && !this.isBlocked(me, row.senderId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  private toChat(me: string, chat: ChatRow): Chat {
    const messages = this.readableMessages(me, chat.id);
    const last = messages.at(-1);
    const readAt = this.store.reads.get(`${chat.id}:${me}`) ?? '';
    const base = {
      id: chat.id,
      lastMessage: last
        ? {
            senderId: last.senderId,
            senderName: this.toSummary(last.senderId).name,
            body: last.body,
            createdAt: last.createdAt,
          }
        : null,
      unreadCount: messages.filter((row) => row.senderId !== me && row.createdAt > readAt).length,
      lastActivityAt: last?.createdAt ?? chat.createdAt,
    };

    if (chat.projectId) {
      const project = this.projectRow(chat.projectId);
      return {
        ...base,
        kind: 'team',
        project: this.toProjectSummary(project),
        memberCount: this.membersOf(project.id).length,
      };
    }
    const match = this.activeMatch(me, chat.matchId ?? '');
    return {
      ...base,
      kind: 'direct',
      matchId: match.id,
      matchedAt: match.createdAt,
      isNew: match.unseenBy === me,
      person: this.toSummary(this.otherPerson(match, me)),
      project: match.projectId ? this.toProjectSummary(this.projectRow(match.projectId)) : null,
    };
  }

  chats(me: string): Chat[] {
    return this.store.chats
      .filter((chat) => this.chatPeople(chat).includes(me))
      .map((chat) => this.toChat(me, chat))
      .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
  }

  chat(me: string, chatId: string): Chat {
    return this.toChat(me, this.openChat(me, chatId));
  }

  messages(me: string, chatId: string, cursor: string | null = null): MessagePage {
    this.openChat(me, chatId);
    const newestFirst = this.readableMessages(me, chatId).reverse();
    const older = cursor ? newestFirst.filter((row) => row.createdAt < cursor) : newestFirst;
    const page = older.slice(0, MESSAGES_PER_PAGE);
    return {
      messages: page.map((row) => this.toMessage(row)),
      nextCursor: older.length > page.length ? (page.at(-1)?.createdAt ?? null) : null,
    };
  }

  private toMessage(row: Store['messages'][number]): Message {
    const { senderId, ...message } = row;
    return { ...message, sender: this.toSummary(senderId) };
  }

  send(me: string, input: { id: string; chatId: string; body: string }): Message {
    const chat = this.openChat(me, input.chatId);
    const checked = checkMessage(input.body);
    if (!checked.ok) throw new ApiError('invalid');

    const existing = this.store.messages.find((row) => row.id === input.id);
    if (existing) {
      if (existing.senderId !== me || existing.chatId !== chat.id) throw new ApiError('invalid');
      return this.toMessage(existing);
    }

    const createdAt = this.timestamp();
    const row = { id: input.id, chatId: chat.id, senderId: me, body: checked.value, createdAt };
    this.store.messages.push(row);
    this.store.reads.set(`${chat.id}:${me}`, createdAt);
    this.notify(
      this.chatPeople(chat).filter((id) => !this.isBlocked(me, id)),
      { type: 'message', chatId: chat.id },
    );
    this.onActivity({ type: 'messaged', chatId: chat.id, senderId: me });
    return this.toMessage(row);
  }

  markRead(me: string, chatId: string): void {
    const { matchId } = this.openChat(me, chatId);
    this.store.reads.set(`${chatId}:${me}`, this.timestamp());
    if (matchId) this.markMatchesSeen(me, [matchId]);
  }

  markMatchesSeen(me: string, matchIds: string[]): void {
    for (const match of this.store.matches) {
      if (match.unseenBy === me && matchIds.includes(match.id)) match.unseenBy = null;
    }
  }

  // Teams ----------------------------------------------------------------------

  private cancelInvites(shouldCancel: (invite: InviteRow) => boolean): void {
    for (const invite of this.store.invites) {
      if (invite.status !== 'pending' || !shouldCancel(invite)) continue;
      invite.status = 'cancelled';
      this.notify([invite.fromId, invite.toId], { type: 'invites' });
    }
  }

  private openSpots(project: ProjectRow, roleId: string): number {
    const role = this.toProject(project).roles.find((item) => item.id === roleId);
    return role ? role.spots - role.filled : 0;
  }

  invites(me: string): Invite[] {
    return this.store.invites
      .filter((row) => row.status === 'pending' && (row.fromId === me || row.toId === me))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((row) => this.toInvite(row));
  }

  invite(me: string, { matchId, roleId }: { matchId: string; roleId: string }): Invite {
    const match = this.activeMatch(me, matchId);
    const toId = this.otherPerson(match, me);
    const project = this.store.projects.find((row) => row.roles.some((role) => role.id === roleId));
    if (!project) throw new ApiError('not_found');
    if (project.ownerId !== me) throw new ApiError('not_allowed');
    if (match.projectId && match.projectId !== project.id) throw new ApiError('not_allowed');
    if (project.status === 'closed') throw new ApiError('project_not_open');
    if (this.isMember(toId, project.id)) throw new ApiError('already_on_team');
    if (this.openSpots(project, roleId) < 1) throw new ApiError('role_full');
    const isWaiting = this.store.invites.some(
      (row) => row.projectId === project.id && row.toId === toId && row.status === 'pending',
    );
    if (isWaiting) throw new ApiError('already_invited');

    const row: InviteRow = {
      id: this.newId(),
      projectId: project.id,
      roleId,
      matchId,
      fromId: me,
      toId,
      status: 'pending',
      createdAt: this.timestamp(),
    };
    this.store.invites.push(row);
    this.notify([me, toId], { type: 'invites' });
    this.onActivity({ type: 'invited', inviteId: row.id });
    return this.toInvite(row);
  }

  answerInvite(me: string, inviteId: string, accept: boolean): void {
    const invite = this.store.invites.find((row) => row.id === inviteId && row.toId === me);
    if (!invite) throw new ApiError('not_found');
    const project = this.projectRow(invite.projectId);
    if (invite.status !== 'pending') {
      // Filling a role cancels its other invites. Say that, and not that someone took it back.
      const roleExists = project.roles.some((role) => role.id === invite.roleId);
      const isTaken = roleExists && this.openSpots(project, invite.roleId) < 1;
      const lostTheSpot = accept && invite.status === 'cancelled' && isTaken;
      throw new ApiError(lostTheSpot ? 'role_full' : 'invite_not_open');
    }

    if (!accept) {
      invite.status = 'declined';
      this.notify([invite.fromId, me], { type: 'invites' });
      return;
    }
    if (project.status === 'closed') throw new ApiError('project_not_open');
    if (this.openSpots(project, invite.roleId) < 1) throw new ApiError('role_full');

    invite.status = 'accepted';
    const joinedAt = this.timestamp();
    const { projectId, roleId } = invite;
    this.store.members.push({ projectId, personId: me, roleId, joinedAt });
    this.store.reads.set(`${this.teamChat(projectId).id}:${me}`, joinedAt);
    if (this.openSpots(project, roleId) < 1) this.cancelInvites((row) => row.roleId === roleId);

    this.notify([invite.fromId, me], { type: 'invites' });
    this.notify(this.memberIds(projectId), { type: 'project', projectId });
    this.notify(this.memberIds(projectId), { type: 'chats' });
  }

  cancelInvite(me: string, inviteId: string): void {
    const invite = this.store.invites.find((row) => row.id === inviteId && row.fromId === me);
    if (!invite) throw new ApiError('not_found');
    if (invite.status !== 'pending') throw new ApiError('invite_not_open');
    this.cancelInvites((row) => row.id === inviteId);
  }

  private endMembership(projectId: string, personId: string): void {
    const people = this.memberIds(projectId);
    this.store.members = this.store.members.filter(
      (row) => row.projectId !== projectId || row.personId !== personId,
    );
    this.notify(people, { type: 'project', projectId });
    this.notify(people, { type: 'chats' });
  }

  leaveProject(me: string, projectId: string): void {
    const project = this.projectRow(projectId);
    if (project.ownerId === me) throw new ApiError('not_allowed');
    if (!this.isMember(me, projectId)) throw new ApiError('not_found');
    this.endMembership(projectId, me);
  }

  removeMember(me: string, projectId: string, personId: string): void {
    this.ownedProject(me, projectId);
    if (personId === me) throw new ApiError('not_allowed');
    if (!this.isMember(personId, projectId)) throw new ApiError('not_found');
    this.endMembership(projectId, personId);
  }

  // Safety ---------------------------------------------------------------------

  private endMatch(match: MatchRow): void {
    match.endedAt = this.timestamp();
    this.cancelInvites((invite) => invite.matchId === match.id);
    this.notify(match.people, { type: 'chats' });
  }

  unmatch(me: string, matchId: string): void {
    this.endMatch(this.activeMatch(me, matchId));
  }

  block(me: string, personId: string): void {
    if (personId === me) throw new ApiError('invalid');
    this.profileRow(personId);
    const alreadyBlocked = this.store.blocks.some(
      (row) => row.blockerId === me && row.blockedId === personId,
    );
    if (!alreadyBlocked) {
      const createdAt = this.timestamp();
      this.store.blocks.push({ blockerId: me, blockedId: personId, createdAt });
    }

    for (const match of this.store.matches) {
      const isBetweenUs = match.people.includes(me) && match.people.includes(personId);
      if (isBetweenUs && !match.endedAt) this.endMatch(match);
    }
    for (const project of this.store.projects) {
      if (project.ownerId === me && this.isMember(personId, project.id)) {
        this.endMembership(project.id, personId);
      }
      if (project.ownerId === personId && this.isMember(me, project.id)) {
        this.endMembership(project.id, me);
      }
    }
    this.notify([me, personId], { type: 'chats' });
  }

  unblock(me: string, personId: string): void {
    this.store.blocks = this.store.blocks.filter(
      (row) => row.blockerId !== me || row.blockedId !== personId,
    );
  }

  blockedPeople(me: string): PersonSummary[] {
    return this.store.blocks
      .filter((row) => row.blockerId === me)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((row) => this.toSummary(row.blockedId));
  }

  report(me: string, input: ReportInput): void {
    this.profileRow(input.personId);
    if (input.personId === me || input.details.length > LIMITS.reportDetails) {
      throw new ApiError('invalid');
    }
    this.store.reports.push({ ...input, reporterId: me, createdAt: this.timestamp() });
  }
}
