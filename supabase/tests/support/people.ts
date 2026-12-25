import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

import type { Api, ConnectionApi, LiveEvent } from '@/api/contract';
import { createApi } from '@/api/supabase/create-api';
import type { Database } from '@/api/supabase/database.types';
import { createFetch } from '@/api/supabase/fetch';
import {
  SESSION_KEY,
  type Client,
  type PhoneNotifications,
  type Platform,
} from '@/api/supabase/platform';
import { cardTarget } from '@/domain/cards';
import { errorCode, type ErrorCode } from '@/domain/errors';
import type { DeckCard, DeckContext, ProfileChanges, ProjectInput } from '@/domain/types';

import { database, settings, sql } from './local-supabase';

export const PASSWORD = 'password-1';

/** Someone with their own phone: their own client, session and connection. */
export interface Person {
  id: string;
  name: string;
  email: string;
  api: Api;
  /** For attacks: what someone could do with the keys in the app and their own token. */
  client: Client;
  phone: TestPhone;
}

/** Stands in for the device. Tests can take it offline or put the app in the background. */
export class TestPhone implements Platform {
  private readonly saved = new Map<string, string>();
  private readonly onlineListeners = new Set<() => void>();
  private readonly activeListeners = new Set<(isActive: boolean) => void>();
  private isOnline = true;

  readonly storage = {
    getItem: (key: string) => this.saved.get(key) ?? null,
    setItem: (key: string, value: string) => void this.saved.set(key, value),
    removeItem: (key: string) => void this.saved.delete(key),
  };

  readonly connection: ConnectionApi = {
    isOnline: () => this.isOnline,
    subscribe: (listener) => {
      this.onlineListeners.add(listener);
      return () => this.onlineListeners.delete(listener);
    },
  };

  onActiveChange(listener: (isActive: boolean) => void) {
    this.activeListeners.add(listener);
    return () => this.activeListeners.delete(listener);
  }

  /** Every request fails while offline, the way it does on a phone without a connection. */
  readonly send: typeof fetch = (input, init) => {
    if (!this.isOnline) return Promise.reject(new TypeError('Network request failed'));
    return fetch(input, init);
  };

  private socket: WebSocket | null = null;

  /** Keeps hold of the live connection, to be able to cut it. */
  readonly transport = ((phone: TestPhone) =>
    class extends WebSocket {
      constructor(...address: ConstructorParameters<typeof WebSocket>) {
        super(...address);
        phone.socket = this;
      }
    })(this);

  /** Cuts the live connection without telling the app, like a train going into a tunnel. */
  dropConnection(): void {
    this.socket?.close();
  }

  /** Acts as if the server sent this over the live connection. */
  receive(data: string): void {
    this.socket?.dispatchEvent(new MessageEvent('message', { data }));
  }

  setOnline(isOnline: boolean): void {
    this.isOnline = isOnline;
    this.onlineListeners.forEach((listener) => listener());
  }

  setActive(isActive: boolean): void {
    this.activeListeners.forEach((listener) => listener(isActive));
  }

  /** Pictures in tests are data addresses. */
  async readFile(uri: string): Promise<ArrayBuffer> {
    return (await fetch(uri)).arrayBuffer();
  }

  newId(): string {
    return randomUUID();
  }

  /** Set it before opening the app. Most tests are on phones that get none. */
  notifications: PhoneNotifications | null = null;
  readonly hasGoogle = true;
  readonly returnUrl = 'buildify://auth-callback';
  /** Stands in for the person on the page of Google. */
  openLogInPage = jest.fn(async (_url: string): Promise<string | null> => null);
  takeReturn = (): string | null => null;
}

const clients: Client[] = [];
const accounts: string[] = [];
const timers = jest.spyOn(globalThis, 'setTimeout');

/** Starts the app. On a phone it was on before, it finds the session it saved there. */
export function openApp(phone = new TestPhone()): Pick<Person, 'api' | 'client' | 'phone'> {
  const client = createClient<Database>(settings.url, settings.publishableKey, {
    auth: { storage: phone.storage, storageKey: SESSION_KEY, flowType: 'pkce' },
    global: { fetch: createFetch(phone.connection, phone.send) },
    realtime: { transport: phone.transport },
  });
  clients.push(client);
  return { phone, client, api: createApi(client, phone) };
}

/** Signs up through Auth and stops there, with onboarding still to do. */
export async function signUp(name: string): Promise<Person> {
  const { phone, client, api } = openApp();
  const email = `${name}-${randomUUID()}@example.com`;
  await api.auth.signUp({ email, password: PASSWORD, isAdult: true });
  const { userId } = (await api.auth.getSession())!;
  accounts.push(userId);
  return { id: userId, name, email, api, client, phone };
}

/** Signs up and finishes onboarding, step by step like the app does. */
export async function join(name: string, changes: ProfileChanges = {}): Promise<Person> {
  const person = await signUp(name);
  const { profiles } = person.api;
  const all = {
    bio: 'I like making things.',
    city: 'Porto',
    skills: ['cad'] as ProfileChanges['skills'],
    interests: ['art'] as ProfileChanges['interests'],
    hoursPerWeek: 5,
    intent: 'looking' as const,
    ...changes,
  };
  const { bio, city, skills, interests, hoursPerWeek, intent, ...others } = all;
  await profiles.completeStep('about', { name, bio, city, ...others });
  await profiles.completeStep('skills', { skills });
  await profiles.completeStep('interests', { interests, hoursPerWeek });
  await profiles.completeStep('intent', { intent });
  return person;
}

/** Logs in on a second phone. */
export async function onAnotherPhone(person: Person): Promise<Person> {
  const other = openApp();
  await other.api.auth.logIn({ email: person.email, password: PASSWORD });
  return { ...person, ...other };
}

/** Deletes everyone a test file signed up and closes every connection. Call it in `afterAll`. */
export async function cleanUp(): Promise<void> {
  await Promise.all(
    clients.flatMap((client) => [client.realtime.disconnect(), client.auth.stopAutoRefresh()]),
  );
  await sql('delete from auth.users where id = any($1)', [accounts]);
  await database.end();
  // Disconnecting leaves a ten second timer behind, and Jest would sit and wait for it.
  timers.mock.results.forEach(({ value }) => (value as NodeJS.Timeout).unref());
}

/** The last email someone got, as HTML. Local Supabase keeps them all and sends none. */
export async function emailTo(email: string): Promise<string> {
  for (let tries = 0; tries < 50; tries++) {
    const query = encodeURIComponent(`to:"${email}"`);
    const found = await fetch(`${settings.mailUrl}/api/v1/search?query=${query}`);
    const { messages } = (await found.json()) as { messages: { ID: string }[] };
    if (messages[0]) {
      const message = await fetch(`${settings.mailUrl}/api/v1/message/${messages[0].ID}`);
      return ((await message.json()) as { HTML: string }).HTML;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('No email arrived.');
}

export const arm: ProjectInput = {
  title: 'Arm',
  pitch: 'A robot arm.',
  description: '',
  stage: 'idea',
  isRemote: false,
  city: 'Porto',
  school: null,
  links: [],
  roles: [
    { skill: 'cad', spots: 1 },
    { skill: 'firmware', spots: 1 },
  ],
};

export const roleFor = (
  project: { roles: { id: string; skill: string }[] },
  skill: string,
): string => project.roles.find((role) => role.skill === skill)!.id;

export const like = (person: Person, targetId: string, projectId: string | null = null) =>
  person.api.deck.swipe({ targetId, projectId, direction: 'like' });

export const pass = (person: Person, targetId: string, projectId: string | null = null) =>
  person.api.deck.swipe({ targetId, projectId, direction: 'pass' });

/** Both like each other, about a project of the first person if there is one. */
export async function match(a: Person, b: Person, projectId: string | null = null) {
  await like(b, a.id, projectId);
  const result = await like(a, b.id, projectId);
  return result.match!;
}

/** An owner with a project, and someone who matched with them on it. */
export async function matchedOnProject(input: ProjectInput = arm) {
  const [owner, ben] = await Promise.all([
    join('ana', { intent: 'has_project' }),
    join('ben', { skills: ['cad', 'firmware'] }),
  ]);
  const project = await owner.api.projects.create(input);
  return { ana: owner, ben, project, match: await match(owner, ben, project.id) };
}

/** Invites someone into a role and lets them accept. */
export async function addToTeam(owner: Person, person: Person, matchId: string, roleId: string) {
  const invite = await owner.api.teams.invite({ matchId, roleId });
  await person.api.teams.answer(invite.id, true);
}

const CARDS_PER_DECK = 30;

/**
 * The deck, with only the people and projects of one test in it. The sample people and those of
 * other tests are in the same database, so they are marked as already answered. Their ids are
 * negative, so none of them counts as this person's last swipe.
 *
 * Other test files keep adding people in between. A deck only has room for 30 cards, so when it is
 * full and strangers are in it, they may have pushed someone out and it is dealt again.
 */
export async function deckOf(
  person: Person,
  world: Person[],
  context: DeckContext = { mode: 'looking' },
): Promise<DeckCard[]> {
  const ids = [person, ...world].map(({ id }) => id);
  const projectId = context.mode === 'hiring' ? context.projectId : null;
  for (let tries = 0; tries < 20; tries++) {
    await hideStrangers(person.id, ids, projectId);
    const cards = await person.api.deck.cards(context);
    const ours = cards.filter((card) => ids.includes(cardTarget(card).targetId));
    if (cards.length < CARDS_PER_DECK || ours.length === cards.length) return ours;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Other tests kept filling this deck.');
}

async function hideStrangers(me: string, ids: string[], projectId: string | null): Promise<void> {
  await sql(
    // The locks leave out people who are being deleted by another test at this very moment.
    `with people as (
      select id from profiles where id <> all ($2) for key share skip locked
    ), projects as (
      select id, owner_id from projects where $3::uuid is null for key share skip locked
    )
    insert into swipes (id, actor_id, target_id, project_id, direction)
    overriding system value
    select -(random() * 9e18)::bigint, $1, card.target_id, card.project_id, 'pass'
    from (
      select id as target_id, $3::uuid as project_id from people
      where $3::uuid is null or exists (select from public.projects p where p.id = $3)
      union all
      select people.id, projects.id from projects join people on people.id = projects.owner_id
    ) card
    -- A test that moves the clock also makes these marks old, and then they have to be renewed.
    on conflict (actor_id, target_id, project_id) do update set created_at = now()
    where swipes.id < 0`,
    [me, ids, projectId],
  );
}

export const names = (cards: DeckCard[]): string[] =>
  cards.map((card) => (card.kind === 'project' ? card.project.title : card.person.name));

export async function expectError(promise: Promise<unknown>, code: ErrorCode): Promise<void> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error && errorCode(error)).toBe(code);
}

/** A note that only tests send, to find out whether notes arrive. */
const KNOCK = 'knock';

/** Collects the live events someone gets. */
export class Listener {
  readonly events: LiveEvent[] = [];
  private readonly stop: () => void;
  private waiting: (() => void)[] = [];
  private isReady = false;

  constructor(person: Person) {
    this.stop = person.api.live.subscribe((event) => {
      if (event.type === 'project' && event.projectId === KNOCK) this.isReady = true;
      else this.events.push(event);
      this.waiting.splice(0).forEach((wake) => wake());
    });
  }

  /**
   * Resolves once updates really arrive. When nobody was connected for a while, Realtime first has
   * to start reading from the database, and what happens before that is lost.
   */
  static async on(person: Person): Promise<Listener> {
    const listener = new Listener(person);
    const note = JSON.stringify({ type: 'project', projectId: KNOCK });
    for (let tries = 0; !listener.isReady; tries++) {
      await sql('select private.tell(array[$1::uuid], $2)', [person.id, note]);
      await listener
        .until(() => listener.isReady, 250)
        .catch((error: unknown) => {
          if (tries > 100) throw error;
        });
    }
    listener.clear();
    return listener;
  }

  /** Waits for a condition to come true, or fails after a few seconds. */
  async until(isDone: (events: LiveEvent[]) => boolean, timeoutMs = 10_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!isDone(this.events)) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`Only got ${JSON.stringify(this.events)}`);
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        new Promise<void>((resolve) => this.waiting.push(resolve)),
        new Promise<void>((resolve) => (timer = setTimeout(resolve, left))),
      ]);
      clearTimeout(timer);
    }
  }

  clear(): void {
    this.events.length = 0;
  }

  close(): void {
    this.stop();
  }
}
