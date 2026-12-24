import { peopleFacts, projectFacts, rankScore } from '@/domain/ranking';
import { interestLabel, skillLabel } from '@/domain/skills';

import type { Activity, DemoBackend } from './backend';
import type { MatchRow, ProfileRow, ProjectRow } from './store';

type Schedule = (task: () => void, delayMs: number) => void;

const REPLY_DELAY = 1600;
const ACCEPT_DELAY = 2200;

/**
 * Makes the sample people behave like people, so one person can try everything alone.
 *
 * They like you back when they have a real reason to, answer the first few messages, accept
 * invites, and invite you to their own projects. They only act through `DemoBackend`, so they
 * follow the same rules as everyone else, and they never react to each other.
 */
export class SampleCrew {
  constructor(
    private readonly backend: DemoBackend,
    private readonly schedule: Schedule,
  ) {}

  react(activity: Activity): void {
    switch (activity.type) {
      case 'ready':
        return this.likePerson(activity.personId);
      case 'project_open':
        return this.likeProject(activity.projectId);
      case 'messaged':
        return this.answerMessage(activity.chatId, activity.senderId);
      case 'invited':
        return this.answerInvite(activity.inviteId);
      case 'matched':
        return;
    }
  }

  private get store() {
    return this.backend.store;
  }

  private isReal(personId: string): boolean {
    return !this.backend.isSample(personId);
  }

  /** Runs later, and quietly gives up if things have changed by then, such as an unmatch. */
  private later(delayMs: number, task: () => void): void {
    this.schedule(() => {
      try {
        task();
      } catch {
        // The chat, match or invite is gone, so there is nothing left to react to.
      }
    }, delayMs);
  }

  private like(actorId: string, targetId: string, projectId: string | null): void {
    const alreadySwiped = this.store.swipes.some(
      (row) => row.actorId === actorId && row.targetId === targetId && row.projectId === projectId,
    );
    if (alreadySwiped) return;
    try {
      this.backend.swipe(actorId, { targetId, projectId, direction: 'like' });
    } catch {
      // Blocked, or the project filled up. Sample people take no for an answer.
    }
  }

  private samplePeople(): ProfileRow[] {
    return this.store.profiles.filter((row) => this.backend.isSample(row.id));
  }

  /** Every second project that needs one of your skills likes you, starting with the best fit. */
  private likePerson(personId: string): void {
    if (!this.isReal(personId)) return;
    const person = this.backend.profileRow(personId);
    if (person.intent === 'has_project') return;

    this.store.projects
      .filter((row) => this.backend.isSample(row.ownerId) && row.status === 'open')
      .map((row) => ({ row, facts: projectFacts(person, this.backend.toProject(row)) }))
      .filter(({ facts }) => facts.matchedSkills.length > 0)
      .sort((a, b) => rankScore(b.facts) - rankScore(a.facts))
      .filter((_, index) => index % 2 === 0)
      .forEach(({ row }) => this.like(row.ownerId, personId, row.id));

    this.samplePeople()
      .filter((row) => row.intent !== 'has_project')
      .map((row) => ({ row, facts: peopleFacts(person, row) }))
      .filter(({ facts }) => facts.sharedInterests.length > 0)
      .sort((a, b) => rankScore(b.facts) - rankScore(a.facts))
      .filter((_, index) => index % 2 === 0)
      .forEach(({ row }) => this.like(row.id, personId, null));
  }

  /** The three people who fit a new project best like it. */
  private likeProject(projectId: string): void {
    const row = this.store.projects.find((project) => project.id === projectId);
    if (!row || !this.isReal(row.ownerId)) return;
    const project = this.backend.toProject(row);

    this.samplePeople()
      .filter((person) => person.intent !== 'has_project')
      .map((person) => ({ person, facts: projectFacts(person, project) }))
      .filter(({ facts }) => facts.matchedSkills.length > 0)
      .sort((a, b) => rankScore(b.facts) - rankScore(a.facts))
      .slice(0, 3)
      .forEach(({ person }) => this.like(person.id, row.ownerId, projectId));
  }

  private answerMessage(chatId: string, senderId: string): void {
    if (!this.isReal(senderId)) return;
    const chat = this.store.chats.find((row) => row.id === chatId);
    if (!chat) return;

    if (chat.projectId) this.answerTeam(chatId, chat.projectId);
    const match = this.store.matches.find((row) => row.id === chat.matchId);
    if (match) this.answerDirect(chatId, match, senderId);
  }

  private say(senderId: string, chatId: string, body: string): void {
    const id = `sample:${chatId}:${this.store.messages.length}`;
    this.backend.send(senderId, { id, chatId, body });
  }

  private answerTeam(chatId: string, projectId: string): void {
    const teammate = this.store.members.find(
      (row) => row.projectId === projectId && this.backend.isSample(row.personId),
    );
    if (!teammate) return;
    const lines = ['Got it. I can take a look tonight.', 'Sounds good to me.'];
    const said = this.store.messages.filter(
      (row) => row.chatId === chatId && row.id.startsWith('sample:'),
    ).length;
    const line = lines[said];
    if (line) this.later(REPLY_DELAY, () => this.say(teammate.personId, chatId, line));
  }

  private answerDirect(chatId: string, match: MatchRow, senderId: string): void {
    const otherId = match.people[0] === senderId ? match.people[1] : match.people[0];
    if (!this.backend.isSample(otherId)) return;
    const project = this.store.projects.find((row) => row.id === match.projectId);
    const lines = this.script(otherId, senderId, project);
    const said = this.store.messages.filter(
      (row) => row.chatId === chatId && row.id.startsWith('sample:'),
    ).length;
    const line = lines[said];
    if (!line) return;

    this.later(REPLY_DELAY, () => {
      this.say(otherId, chatId, line);
      if (project?.ownerId === otherId && said === 0) this.inviteToOwnProject(match, project);
    });
  }

  private script(from: string, to: string, project: ProjectRow | undefined): string[] {
    const me = this.backend.profileRow(from);
    const them = this.backend.profileRow(to);
    const firstName = them.name.split(' ')[0] ?? them.name;

    if (!project) {
      const shared = me.interests.find((interest) => them.interests.includes(interest));
      const topic = shared ? interestLabel(shared).toLowerCase() : 'making things';
      return [
        `Hi ${firstName}! Looks like we are both into ${topic}. Is there an idea you keep coming back to?`,
        'I would be up for that. Want to start it as a project, so we can plan it in one place?',
        'Good. I am free most evenings this week.',
      ];
    }
    const { matchedSkills } = projectFacts(
      project.ownerId === from ? them : me,
      this.backend.toProject(project),
    );
    const skill = matchedSkills[0] ? skillLabel(matchedSkills[0]) : 'a spare pair of hands';
    if (project.ownerId === from) {
      return [
        `Hi ${firstName}! ${skill} is exactly what we are missing. I sent you an invite, have a look.`,
        'Take your time. The project page has everything we have so far.',
        'See you in the team chat.',
      ];
    }
    return [
      `Hi ${firstName}! ${project.title} sounds good. What are you stuck on right now?`,
      `I can help with that. I have about ${me.hoursPerWeek} hours a week.`,
      'Happy to join if the spot is still open.',
    ];
  }

  private inviteToOwnProject(match: MatchRow, project: ProjectRow): void {
    const personId = match.people.find((id) => id !== project.ownerId);
    if (!personId) return;
    const view = this.backend.toProject(project);
    const { matchedSkills } = projectFacts(this.backend.profileRow(personId), view);
    const openRole =
      view.roles.find((role) => matchedSkills.includes(role.skill)) ??
      view.roles.find((role) => role.filled < role.spots);
    if (openRole) this.backend.invite(project.ownerId, { matchId: match.id, roleId: openRole.id });
  }

  private answerInvite(inviteId: string): void {
    const invite = this.store.invites.find((row) => row.id === inviteId);
    if (!invite || !this.backend.isSample(invite.toId)) return;
    this.later(ACCEPT_DELAY, () => {
      this.backend.answerInvite(invite.toId, inviteId, true);
      const chat = this.store.chats.find((row) => row.matchId === invite.matchId);
      if (chat) this.say(invite.toId, chat.id, 'I am in. See you in the team chat.');
    });
  }
}
