import { randomUUID } from 'node:crypto';

import { SKILLS } from '@/domain/skills';
import type { Intent, ProfileChanges, ProjectInput } from '@/domain/types';

import { Dice } from './support/dice';
import { cleanUp } from './support/people';
import { NOWHERE, TwoWorlds } from './support/two-worlds';

/**
 * The demo and the database have to follow the same rules. Here a few people do hundreds of random
 * things in both, and every answer and every error on the way has to be the same.
 */

afterAll(cleanUp);

const A_FEW_SKILLS = SKILLS.slice(0, 12).map(({ id }) => id);

/** One random session. Its data comes from the demo, which is quick to look things up in. */
class RandomSession {
  readonly world = new TwoWorlds();

  constructor(private readonly dice: Dice) {}

  private get store() {
    return this.world.store;
  }

  async start(): Promise<void> {
    const intents: Intent[] = ['both', 'both', 'looking', 'looking', 'has_project'];
    for (const [i, intent] of intents.entries()) {
      await this.world.add(`p${i}`, {
        intent,
        skills: this.dice.some(A_FEW_SKILLS, 2, 6),
        interests: ['art', 'books'],
        school: this.dice.pick([null, 'NTNU']),
      });
    }
    await this.world.add('unfinished', null);
  }

  // Choosing -------------------------------------------------------------------

  /**
   * Two times out of three someone does a thing that makes sense. Otherwise it is anyone doing
   * anything to anything, which is mostly refused, and has to be refused in the same way.
   */
  private choose<Choice>(sensible: Choice[], anything: () => Choice): Choice {
    return sensible.length > 0 && this.dice.chance(0.67) ? this.dice.pick(sensible) : anything();
  }

  private any(rows: readonly { id: string }[]): string {
    return rows.length === 0 || this.dice.chance(0.03) ? NOWHERE : this.dice.pick(rows).id;
  }

  private anyone(): string {
    return this.dice.pick(this.store.users).id;
  }

  private anyProject(): string | null {
    return this.dice.chance(0.4) ? null : this.any(this.store.projects);
  }

  private ownProject(): { who: string; projectId: string } {
    return this.choose(
      this.store.projects.map(({ id, ownerId }) => ({ who: ownerId, projectId: id })),
      () => ({ who: this.anyone(), projectId: this.any(this.store.projects) }),
    );
  }

  private ownChat(): { who: string; chatId: string } {
    const people = (chat: { matchId: string | null; projectId: string | null }) =>
      this.store.matches.find(({ id }) => id === chat.matchId)?.people ??
      this.store.members
        .filter(({ projectId }) => projectId === chat.projectId)
        .map(({ personId }) => personId);
    return this.choose(
      this.store.chats.flatMap((chat) => people(chat).map((who) => ({ who, chatId: chat.id }))),
      () => ({ who: this.anyone(), chatId: this.any(this.store.chats) }),
    );
  }

  /** Always valid: with a mistake in it, the app complains before it asks the server anything. */
  private form(): ProjectInput {
    const { dice } = this;
    return {
      title: dice.pick(['Arm', 'Leg', '  A   lamp ']),
      pitch: 'One line.',
      description: 'Text\n\n\n\nwith gaps',
      stage: dice.pick(['idea', 'in_progress', 'prototype', 'launched']),
      isRemote: dice.chance(0.3),
      city: dice.pick(['Porto', 'porto', 'Oslo']),
      school: dice.pick([null, 'NTNU', '']),
      links: dice.pick([[], ['example.com']]),
      roles: dice.some(A_FEW_SKILLS, 1, 3).map((skill) => ({ skill, spots: dice.pick([1, 1, 2]) })),
    };
  }

  // Doing ----------------------------------------------------------------------

  /** Everything people do in the app, and how often. */
  private readonly actions: [times: number, act: () => Promise<unknown>][] = [
    [24, () => this.swipe()],
    [4, () => this.undo()],
    [8, () => this.lookAtDeck()],
    [5, () => this.createProject()],
    [6, () => this.updateProject()],
    [4, () => this.changeStatus()],
    [8, () => this.lookAtProjects()],
    [8, () => this.lookAtChats()],
    [12, () => this.write()],
    [14, () => this.invite()],
    [14, () => this.answer()],
    [3, () => this.cancel()],
    [4, () => this.leaveOrRemove()],
    [4, () => this.endThings()],
    [4, () => this.lookAtPeople()],
    [2, () => this.editProfile()],
  ];

  async step(): Promise<void> {
    const hat = this.actions.flatMap(([times, act]) => Array<typeof act>(times).fill(act));
    await this.dice.pick(hat)();
  }

  private swipe() {
    const { who, targetId, projectId } = this.choose(
      // Liking someone back.
      this.store.swipes
        .filter(({ direction }) => direction === 'like')
        .map((like) => ({ who: like.targetId, targetId: like.actorId, projectId: like.projectId }))
        .filter(({ who, targetId, projectId }) => {
          const isTheirs = ({ people }: { people: string[] }) =>
            people.includes(who) && people.includes(targetId);
          return !this.store.matches.some((row) => isTheirs(row) && row.projectId === projectId);
        }),
      () => ({
        who: this.anyone(),
        targetId: this.any(this.store.users),
        projectId: this.anyProject(),
      }),
    );
    const direction = this.dice.chance(0.85) ? 'like' : 'pass';
    return this.world.both(who, `swipes ${direction}`, (api, id) =>
      api.deck.swipe({ targetId: id(targetId), projectId: projectId && id(projectId), direction }),
    );
  }

  private undo() {
    const { who, targetId, projectId } = this.choose(
      this.store.swipes.slice(-3).map((swipe) => ({ who: swipe.actorId, ...swipe })),
      () => ({
        who: this.anyone(),
        targetId: this.any(this.store.users),
        projectId: this.anyProject(),
      }),
    );
    return this.world.both(who, 'undoes a swipe', (api, id) =>
      api.deck.undo({ targetId: id(targetId), projectId: projectId && id(projectId) }),
    );
  }

  private async lookAtDeck() {
    await this.world.both(this.anyone(), 'looks for something', (api) =>
      api.deck.cards({ mode: 'looking' }),
    );
    const { who, projectId } = this.ownProject();
    await this.world.both(who, 'looks for people', (api, id) =>
      api.deck.cards({ mode: 'hiring', projectId: id(projectId) }),
    );
  }

  private async createProject() {
    const form = this.form();
    const matchId = this.dice.chance(0.4) ? this.any(this.store.matches) : null;
    const skill = this.dice.chance(0.8) ? form.roles[0]!.skill : 'music';
    const match = this.store.matches.find(({ id }) => id === matchId);
    const who = this.choose(match?.people ?? [], () => this.anyone());
    await this.world.both(who, 'creates a project', (api, id) =>
      api.projects.create(form, matchId ? { matchId: id(matchId), skill } : undefined),
    );
    // It may have come with an invite.
    await this.world.both(who, 'lists invites', (api) => api.teams.invites());
  }

  private updateProject() {
    const { who, projectId } = this.ownProject();
    const form = this.form();
    const project = this.store.projects.find(({ id }) => id === projectId);
    const strange = this.dice.pick(this.store.projects)?.roles ?? [];
    const kept = this.dice.some(
      this.choose([project?.roles ?? []], () => strange),
      0,
      3,
    );
    const skills = form.roles.map(({ skill }) => skill);
    const roles = form.roles.map((role, i) => {
      const old = kept[i];
      // Most roles keep their skill too. Otherwise nearly every change would be refused.
      const skill = old && !skills.includes(old.skill) && this.dice.chance(0.7) ? old.skill : null;
      return { ...role, ...(old && { id: old.id }), ...(skill && { skill }) };
    });
    return this.world.both(who, 'updates a project', (api, id) =>
      api.projects.update(id(projectId), {
        ...form,
        roles: roles.map((role) => (role.id ? { ...role, id: id(role.id) } : role)),
      }),
    );
  }

  private changeStatus() {
    const { who, projectId } = this.ownProject();
    const status = this.dice.pick(['open', 'open', 'paused', 'closed'] as const);
    return this.world.both(who, `sets a project to ${status}`, (api, id) =>
      api.projects.setStatus(id(projectId), status),
    );
  }

  private async lookAtProjects() {
    const projectId = this.any(this.store.projects);
    await this.world.both(this.anyone(), 'opens a project', (api, id) =>
      api.projects.get(id(projectId)),
    );
    await this.world.both(this.anyone(), 'lists projects', (api) => api.projects.mine());
  }

  private async lookAtChats() {
    const { who, chatId } = this.ownChat();
    await this.world.both(who, 'lists chats', (api) => api.chats.list());
    await this.world.both(who, 'opens a chat', (api, id) => api.chats.get(id(chatId)));
    await this.world.both(who, 'reads', (api, id) => api.chats.messages(id(chatId)));
    if (this.dice.chance(0.5)) {
      await this.world.both(who, 'marks as read', (api, id) => api.chats.markRead(id(chatId)));
    }
    if (this.dice.chance(0.5)) {
      const matchIds = [this.any(this.store.matches), this.any(this.store.matches)];
      await this.world.both(who, 'sees matches', (api, id) =>
        api.chats.markMatchesSeen(matchIds.map(id)),
      );
    }
  }

  private write() {
    const { who, chatId } = this.ownChat();
    const message = { id: randomUUID(), body: this.dice.pick(['Hi', 'How are\n\n\n\nyou?']) };
    return this.world.both(who, 'writes', (api, id) =>
      api.chats.send({ ...message, chatId: id(chatId) }),
    );
  }

  private invite() {
    const { matches, projects } = this.store;
    const { who, matchId, roleId } = this.choose(
      matches.flatMap((match) =>
        projects
          .filter(({ ownerId }) => match.people.includes(ownerId))
          .filter(({ id }) => match.projectId === null || match.projectId === id)
          .flatMap(({ ownerId, roles }) =>
            roles.map((role) => ({ who: ownerId, matchId: match.id, roleId: role.id })),
          ),
      ),
      () => ({
        who: this.anyone(),
        matchId: this.any(matches),
        roleId: this.any(projects.flatMap(({ roles }) => roles)),
      }),
    );
    return this.world.both(who, 'invites', (api, id) =>
      api.teams.invite({ matchId: id(matchId), roleId: id(roleId) }),
    );
  }

  private async answer() {
    const { who, inviteId } = this.choose(
      this.store.invites.slice(-6).map(({ id, toId }) => ({ who: toId, inviteId: id })),
      () => ({ who: this.anyone(), inviteId: this.any(this.store.invites) }),
    );
    await this.world.both(who, 'lists invites', (api) => api.teams.invites());
    const accept = this.dice.chance(0.8);
    await this.world.both(who, accept ? 'accepts' : 'declines', (api, id) =>
      api.teams.answer(id(inviteId), accept),
    );
  }

  private cancel() {
    const { who, inviteId } = this.choose(
      this.store.invites.slice(-4).map(({ id, fromId }) => ({ who: fromId, inviteId: id })),
      () => ({ who: this.anyone(), inviteId: this.any(this.store.invites) }),
    );
    return this.world.both(who, 'cancels an invite', (api, id) => api.teams.cancel(id(inviteId)));
  }

  private leaveOrRemove() {
    const { projectId, personId } = this.choose(this.store.members, () => ({
      projectId: this.any(this.store.projects),
      personId: this.any(this.store.users),
    }));
    if (this.dice.chance(0.5)) {
      const who = personId === NOWHERE ? this.anyone() : personId;
      return this.world.both(who, 'leaves', (api, id) => api.teams.leave(id(projectId)));
    }
    const owner = this.store.projects.find(({ id }) => id === projectId)?.ownerId;
    const who = this.choose(owner ? [owner] : [], () => this.anyone());
    return this.world.both(who, 'removes someone', (api, id) =>
      api.teams.remove(id(projectId), id(personId)),
    );
  }

  private async endThings() {
    const matchId = this.any(this.store.matches);
    const personId = this.any(this.store.users);
    const who = this.anyone();
    if (this.dice.chance(0.4)) {
      await this.world.both(who, 'unmatches', (api, id) => api.safety.unmatch(id(matchId)));
    } else if (this.dice.chance(0.4)) {
      await this.world.both(who, 'blocks', (api, id) => api.safety.block(id(personId)));
    } else {
      await this.world.both(who, 'unblocks', (api, id) => api.safety.unblock(id(personId)));
      await this.world.both(who, 'reports', (api, id) =>
        api.safety.report({ personId: id(personId), reason: 'other', details: '' }),
      );
    }
    await this.world.both(who, 'lists blocked people', (api) => api.safety.blocked());
  }

  private async lookAtPeople() {
    const personId = this.any(this.store.users);
    await this.world.both(this.anyone(), 'opens a profile', (api, id) =>
      api.profiles.get(id(personId)),
    );
    await this.world.both(this.anyone(), 'opens their own profile', (api) => api.profiles.me());
  }

  private editProfile() {
    const changes = this.dice.pick<ProfileChanges>([
      { skills: this.dice.some(A_FEW_SKILLS, 1, 5) },
      { intent: this.dice.pick<Intent>(['looking', 'both', 'has_project']) },
      { school: this.dice.pick([null, 'NTNU']) },
      { city: '' },
    ]);
    return this.world.both(this.anyone(), 'edits their profile', (api) =>
      api.profiles.update(changes),
    );
  }
}

const outcomes = new Set<string>();

it.each([1, 2, 3, 4, 5, 6])(
  'does the same as the demo, for 300 random things in a row (%i)',
  async (seed) => {
    const session = new RandomSession(new Dice(seed));
    await session.start();
    for (let i = 0; i < 300; i++) await session.step();
    // Without the name of who did it.
    session.world.log.forEach((line) => outcomes.add(line.slice(line.indexOf(' ') + 1)));
  },
  60_000,
);

it('got to everything that matters in those sessions', () => {
  expect([...outcomes]).toEqual(
    expect.arrayContaining([
      'swipes like: ok',
      'swipes like: project_not_open',
      'undoes a swipe: ok',
      'undoes a swipe: cannot_undo',
      'creates a project: ok',
      'creates a project: invalid',
      'updates a project: ok',
      'updates a project: role_in_use',
      'sets a project to closed: ok',
      'writes: ok',
      'writes: not_found',
      'marks as read: ok',
      'invites: ok',
      'invites: role_full',
      'invites: already_invited',
      'invites: already_on_team',
      'invites: project_not_open',
      'accepts: ok',
      'accepts: role_full',
      'accepts: invite_not_open',
      'declines: ok',
      'cancels an invite: ok',
      'leaves: ok',
      'removes someone: ok',
      'unmatches: ok',
      'blocks: ok',
      'unblocks: ok',
    ]),
  );
});
