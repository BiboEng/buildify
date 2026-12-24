import type { Api } from '@/api/contract';
import { createDemoApi } from '@/api/demo/create-demo-api';
import { errorCode } from '@/domain/errors';
import type { ProfileChanges } from '@/domain/types';

import { deckOf, join, PASSWORD, signUp, type Person } from './people';

const isDemoId = (value: unknown): value is string =>
  typeof value === 'string' && /^demo-\d+$/.test(value);
const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(value);
const isTime = (value: unknown): boolean =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value);

/** An id that exists in neither world. */
export const NOWHERE = 'demo-0';
const NOWHERE_REAL = '00000000-0000-4000-8000-000000000000';

/**
 * The same people in the demo and in the database, doing the same things in both. Everything is
 * named by its id in the demo, and the matching id in the database is looked up.
 */
export class TwoWorlds {
  private readonly demo = createDemoApi({ withSampleData: false });
  /** The demo's data, to find out what would make sense to do next. */
  readonly store = this.demo.controls.backend.store;
  /** What was done and how it ended, for when the two disagree. */
  readonly log: string[] = [];

  private readonly people = new Map<string, Person>();
  private readonly realIds = new Map<string, string>();

  /** Signs someone up in both, and finishes their onboarding unless `changes` is null. */
  async add(name: string, changes: ProfileChanges | null): Promise<void> {
    const person = await (changes ? join(name, changes) : signUp(name));
    await this.demo.auth.signUp({ email: person.email, password: PASSWORD, isAdult: true });
    const { userId } = (await this.demo.auth.getSession())!;
    this.people.set(userId, person);
    this.realIds.set(userId, person.id);
    if (!changes) return;

    const {
      id: _id,
      photoUrl: _photo,
      onboardingStep: _step,
      ...profile
    } = await person.api.profiles.me();
    await this.demo.profiles.update(profile);
    for (const step of ['about', 'skills', 'interests', 'intent'] as const) {
      await this.demo.profiles.completeStep(step, {});
    }
  }

  private async apis(who: string): Promise<{ demo: Api; real: Api }> {
    const person = this.people.get(who)!;
    await this.demo.auth.logOut();
    await this.demo.auth.logIn({ email: person.email, password: PASSWORD });
    const everyone = [...this.people.values()];
    const deck = {
      ...person.api.deck,
      // Without the people of other tests in it.
      cards: (context: Parameters<typeof deckOf>[2]) => deckOf(person, everyone, context),
    };
    return { demo: this.demo, real: { ...person.api, deck } };
  }

  /** Remembers which ids belong together: the ones in the same place in both answers. */
  private learn(demo: unknown, real: unknown): void {
    if (isDemoId(demo) && isUuid(real) && !this.realIds.has(demo)) this.realIds.set(demo, real);
    if (typeof demo !== 'object' || typeof real !== 'object' || !demo || !real) return;
    for (const [key, value] of Object.entries(demo)) {
      this.learn(value, (real as Record<string, unknown>)[key]);
    }
  }

  /** The demo's answer as the database should have given it. Times differ, so those are copied. */
  private expected(demo: unknown, real: unknown): unknown {
    if (isTime(demo) && isTime(real)) return real;
    if (isDemoId(demo)) return this.realIds.get(demo) ?? demo;
    if (typeof demo !== 'object' || demo === null) return demo;
    const other = (real ?? {}) as Record<string, unknown>;
    const entries = Object.entries(demo).map(
      ([key, value]) => [key, this.expected(value, other[key])] as const,
    );
    return Array.isArray(demo) ? entries.map(([, value]) => value) : Object.fromEntries(entries);
  }

  /**
   * Does one thing in both worlds and expects the same answer, or the same error. `id` turns an id
   * into the right one for the world it is happening in. Returns the demo's answer.
   */
  async both<Answer>(
    who: string,
    what: string,
    act: (api: Api, id: (demoId: string) => string) => Promise<Answer>,
  ): Promise<Answer | null> {
    const outcomeOf = (work: Promise<Answer>) =>
      work.then(
        (answer) => ({ answer }),
        (error: unknown) => ({ error: errorCode(error) }),
      );
    const apis = await this.apis(who);
    const demo = await outcomeOf(act(apis.demo, (id) => id));
    const real = await outcomeOf(act(apis.real, (id) => this.realIds.get(id) ?? NOWHERE_REAL));

    this.log.push(`${this.people.get(who)!.name} ${what}: ${'error' in demo ? demo.error : 'ok'}`);
    this.learn(demo, real);
    const recent = this.log.slice(-12);
    expect({ recent, ...real }).toEqual({ recent, ...(this.expected(demo, real) as object) });
    return 'answer' in demo ? (demo.answer as Answer) : null;
  }
}
