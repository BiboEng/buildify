import { randomUUID } from 'node:crypto';

import type { PhoneNotifications } from '@/api/supabase/platform';
import type { NotificationState } from '@/domain/types';

import { sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  emailTo,
  join,
  like,
  match,
  matchedOnProject,
  openApp,
  PASSWORD,
  roleFor,
  TestPhone,
  type Person,
} from './support/people';

/** Nothing in here may reach Expo. Port 9 answers nobody. */
const NOWHERE = 'http://127.0.0.1:9';
let realAddress: string;

beforeAll(async () => {
  [{ address: realAddress }] = (await sql<{ address: string }>(
    'select address from private.push_service',
  )) as [{ address: string }];
  await sql('update private.push_service set address = $1', [NOWHERE]);
});
afterAll(async () => {
  await sql('update private.push_service set address = $1', [realAddress]);
  await cleanUp();
});

/** The notifications of a phone, with its owner's answer to "may this app send you any?". */
class Notifier implements PhoneNotifications {
  token = `ExponentPushToken[${randomUUID()}]`;
  permission: NotificationState = 'on';
  stops = 0;
  private newAddress = () => {};
  tap: (url: unknown) => void = () => {};

  state = async () => this.permission;
  ask = async () => {
    if (this.permission === 'not_asked') this.permission = 'on';
    return this.permission;
  };
  address = async () => this.token;
  stop = async () => void (this.stops += 1);
  onNewAddress = (listener: () => void) => {
    this.newAddress = listener;
    return () => {};
  };
  onTap = (listener: (url: unknown) => void) => {
    this.tap = listener;
    return () => {};
  };
  moveTo(token: string) {
    this.token = token;
    this.newAddress();
  }
}

type Notified = Person & { notifier: Notifier };

const phonesOf = async (person: Person) =>
  (
    await sql<{ token: string }>('select token from private.phones where person_id = $1', [
      person.id,
    ])
  ).map(({ token }) => token);

async function until(check: () => Promise<boolean>) {
  for (let tries = 0; tries < 100; tries++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('It never happened.');
}

const quietMoment = () => new Promise((resolve) => setTimeout(resolve, 300));

/** Logs in on a phone that gets notifications. */
async function withNotifications(person: Person, notifier = new Notifier()): Promise<Notified> {
  const phone = new TestPhone();
  phone.notifications = notifier;
  const app = openApp(phone);
  await app.api.auth.logIn({ email: person.email, password: PASSWORD });
  if (notifier.permission === 'on') {
    await until(async () => (await phonesOf(person)).includes(notifier.token));
  }
  return { ...person, ...app, notifier };
}

interface Sent {
  to: string;
  title: string;
  body: string;
  channelId: string;
  data: { url: string };
}

/** Everything that was sent to someone's phone, oldest first. */
const sentTo = async ({ notifier }: Notified): Promise<Sent[]> =>
  (
    await sql<{ item: Sent }>(
      `select item from private.push_requests, jsonb_array_elements(items) item
       where kind = 'send' and item ->> 'to' = $1 order by id`,
      [notifier.token],
    )
  ).map(({ item }) => item);

const say = (person: Person, chatId: string, body = 'The code is 1234.') =>
  person.api.chats.send({ id: randomUUID(), chatId, body });

describe('a match', () => {
  it('is sent to the one who liked first, and not to the one who sees it happen', async () => {
    const [ana, ben] = (await Promise.all(
      [await join('ana'), await join('ben')].map((person) => withNotifications(person)),
    )) as [Notified, Notified];
    await like(ana, ben.id);
    expect(await sentTo(ben)).toEqual([]);
    await like(ben, ana.id);
    expect(await sentTo(ben)).toEqual([]);
    expect(await sentTo(ana)).toEqual([
      {
        to: ana.notifier.token,
        title: 'You matched with ben',
        body: 'You are both looking for something to build.',
        sound: 'default',
        priority: 'high',
        channelId: 'matches',
        data: { url: '/matches' },
      },
    ]);
  });

  it('names the project, and goes to every phone they are logged in on', async () => {
    const ana = await join('ana', { intent: 'has_project' });
    const project = await ana.api.projects.create(arm);
    const ben = await join('ben');
    const [phone, tablet] = [await withNotifications(ben), await withNotifications(ben)];
    await match(ana, ben, project.id);
    for (const device of [phone, tablet]) {
      expect(await sentTo(device)).toMatchObject([
        { title: 'You matched with ana', body: 'You matched on Arm.' },
      ]);
    }
  });
});

describe('an invite', () => {
  it('goes to whoever is invited, and the owner hears when they join', async () => {
    const world = await matchedOnProject();
    const [ana, ben] = [await withNotifications(world.ana), await withNotifications(world.ben)];
    await addToTeam(ana, ben, world.match.id, roleFor(world.project, 'cad'));
    const { teamChatId } = await ana.api.projects.get(world.project.id);
    expect(await sentTo(ben)).toMatchObject([
      {
        title: 'ana invited you to Arm',
        body: 'Your role would be CAD.',
        data: { url: '/matches' },
      },
    ]);
    expect(await sentTo(ana)).toMatchObject([
      { title: 'ben joined Arm', data: { url: `/chat/${teamChatId}` } },
    ]);
  });

  it('that is declined or cancelled is not worth a notification', async () => {
    const world = await matchedOnProject();
    const ana = await withNotifications(world.ana);
    const invite = () =>
      ana.api.teams.invite({ matchId: world.match.id, roleId: roleFor(world.project, 'cad') });
    await world.ben.api.teams.answer((await invite()).id, false);
    await ana.api.teams.cancel((await invite()).id);
    expect(await sentTo(ana)).toEqual([]);
  });
});

describe('a message', () => {
  it('says who wrote and never what', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { chatId } = await match(ana, ben);
    const [forAna, forBen] = [await withNotifications(ana), await withNotifications(ben)];
    await say(ana, chatId);
    expect(await sentTo(forAna)).toEqual([]);
    const sent = await sentTo(forBen);
    expect(sent).toMatchObject([
      { title: 'ana', body: 'Sent you a message.', data: { url: `/chat/${chatId}` } },
    ]);
    expect(JSON.stringify(sent)).not.toContain('1234');
  });

  it('is one notification when several come in a row', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { chatId } = await match(ana, ben);
    const forBen = await withNotifications(ben);
    const count = async () => (await sentTo(forBen)).length;
    for (const body of ['Hi', 'Are you', 'there?']) await say(ana, chatId, body);
    expect(await count()).toBe(1);

    // Once they have read it, the next one is news.
    await forBen.api.chats.markRead(chatId);
    await say(ana, chatId);
    expect(await count()).toBe(2);
    await say(ana, chatId);
    expect(await count()).toBe(2);

    // And so is one that comes a while later.
    await sql(
      `update messages set created_at = created_at - interval '3 minutes' where chat_id = $1`,
      [chatId],
    );
    await sql(`update chat_reads set read_at = read_at - interval '3 minutes' where chat_id = $1`, [
      chatId,
    ]);
    await say(ana, chatId);
    expect(await count()).toBe(3);
  });

  it('reaches the team, but not from someone they blocked', async () => {
    const { ana, ben, project, match: withBen } = await matchedOnProject();
    const cy = await join('cy');
    const withCy = await match(ana, cy, project.id);
    await addToTeam(ana, ben, withBen.id, roleFor(project, 'cad'));
    await addToTeam(ana, cy, withCy.id, roleFor(project, 'firmware'));
    await cy.api.safety.block(ben.id);
    const [forAna, forCy] = [await withNotifications(ana), await withNotifications(cy)];
    const { teamChatId } = await ana.api.projects.get(project.id);
    await say(ben, teamChatId!);
    expect(await sentTo(forAna)).toMatchObject([{ title: 'Arm', body: 'ben sent a message.' }]);
    expect(await sentTo(forCy)).toEqual([]);
  });

  it('is sent also when notifications are broken', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { chatId } = await match(ana, ben);
    const forBen = await withNotifications(ben);
    await sql('delete from private.push_service');
    try {
      await say(ana, chatId, 'Still here');
    } finally {
      await sql('insert into private.push_service (address) values ($1)', [NOWHERE]);
    }
    expect(await sentTo(forBen)).toEqual([]);
    expect((await ben.api.chats.messages(chatId)).messages).toMatchObject([{ body: 'Still here' }]);
  });
});

describe('a phone', () => {
  it('stops getting them after logging out', async () => {
    const ben = await withNotifications(await join('ben'));
    await ben.api.auth.logOut();
    await until(async () => (await phonesOf(ben)).length === 0);
    expect(ben.notifier.stops).toBe(1);
  });

  it('stops by itself when they log out without a connection', async () => {
    const ben = await withNotifications(await join('ben'));
    ben.phone.setOnline(false);
    await ben.api.auth.logOut();
    await until(async () => ben.notifier.stops === 1);
  });

  it('stops when a forgotten password is changed on another phone', async () => {
    const ben = await withNotifications(await join('ben'));
    const other = openApp();
    await other.api.auth.requestPasswordReset(ben.email);
    const code = /\d{6}/.exec((await emailTo(ben.email)).replace(/<style[\s\S]*?<\/style>/g, ''))!;
    await other.api.auth.resetPassword({
      email: ben.email,
      code: code[0],
      password: 'password-2',
    });
    await until(async () => (await phonesOf(ben)).length === 0);
  });

  it('belongs to whoever logged in on it last', async () => {
    const notifier = new Notifier();
    const ana = await withNotifications(await join('ana'), notifier);
    const ben = await withNotifications(await join('ben'), notifier);
    expect(await phonesOf(ana)).toEqual([]);
    expect(await phonesOf(ben)).toEqual([notifier.token]);
  });

  it('is forgotten with the account', async () => {
    const ben = await withNotifications(await join('ben'));
    await ben.api.auth.deleteAccount();
    expect(await phonesOf(ben)).toEqual([]);
  });

  it('is only known once its owner said yes', async () => {
    const notifier = new Notifier();
    notifier.permission = 'not_asked';
    const ben = await withNotifications(await join('ben'), notifier);
    await quietMoment();
    expect(await phonesOf(ben)).toEqual([]);
    expect(await ben.api.notifications.state()).toBe('not_asked');
    expect(await ben.api.notifications.turnOn()).toBe('on');
    expect(await phonesOf(ben)).toEqual([notifier.token]);

    notifier.permission = 'off';
    expect(await ben.api.notifications.turnOn()).toBe('off');
  });

  it('is registered later when it was offline, or turned on in its settings', async () => {
    const notifier = new Notifier();
    notifier.permission = 'off';
    const ben = await withNotifications(await join('ben'), notifier);
    notifier.permission = 'on';
    ben.phone.setOnline(false);
    ben.phone.setActive(true);
    await quietMoment();
    expect(await phonesOf(ben)).toEqual([]);
    ben.phone.setOnline(true);
    await until(async () => (await phonesOf(ben)).length === 1);

    const next = `ExponentPushToken[${randomUUID()}]`;
    notifier.moveTo(next);
    await until(async () => (await phonesOf(ben))[0] === next);
    expect(await phonesOf(ben)).toHaveLength(1);
  });

  it('is still known when the app opens again', async () => {
    const ben = await withNotifications(await join('ben'));
    await sql('delete from private.phones where person_id = $1', [ben.id]);
    openApp(ben.phone);
    await until(async () => (await phonesOf(ben)).length === 1);
  });

  it('is offered notifications once', async () => {
    const ben = await withNotifications(await join('ben'));
    expect(ben.api.notifications.takeOffer()).toBe(true);
    expect(ben.api.notifications.takeOffer()).toBe(false);
    expect(openApp(ben.phone).api.notifications.takeOffer()).toBe(false);
  });

  it('refuses an address that is not one', async () => {
    const ben = await join('ben');
    for (const p_token of [
      '',
      'https://evil.example',
      'ExponentPushToken[a],ExponentPushToken[b]',
    ]) {
      expect((await ben.client.rpc('register_phone', { p_token })).error).not.toBeNull();
    }
    expect(await phonesOf(ben)).toEqual([]);
  });

  it('only opens chats and matches from a tap', async () => {
    const ben = await withNotifications(await join('ben'));
    const opened: string[] = [];
    ben.api.notifications.onOpen((path) => opened.push(path));
    const chat = `/chat/${randomUUID()}`;
    const strange = ['https://evil.example', '/settings', '/chat/../settings', '', null, 4];
    for (const url of ['/matches', ...strange, chat]) ben.notifier.tap(url);
    expect(opened).toEqual(['/matches', chat]);
  });

  it('that cannot get any says so', async () => {
    const { api } = await join('ben');
    expect(api.notifications.isAvailable).toBe(false);
    expect(await api.notifications.turnOn()).toBe('off');
  });
});

describe('phones without the app', () => {
  let nextId = -1;
  /** Expo's answer to a request, as pg_net saves it. */
  async function answer(kind: 'send' | 'receipts', items: object[], status: number, body: string) {
    const id = nextId--;
    await sql('delete from private.push_requests where id = $1', [id]);
    await sql('delete from net._http_response where id = $1', [id]);
    await sql('insert into private.push_requests (id, kind, items) values ($1, $2, $3)', [
      id,
      kind,
      JSON.stringify(items),
    ]);
    await sql('insert into net._http_response (id, status_code, content) values ($1, $2, $3)', [
      id,
      status,
      body,
    ]);
    await sql('select private.check_pushes()');
    await sql('delete from net._http_response where id = $1', [id]);
    expect(await sql('select from private.push_requests where id = $1', [id])).toHaveLength(0);
  }

  const gone = { status: 'error', details: { error: 'DeviceNotRegistered' } };

  it('are dropped when Expo says so right away', async () => {
    const [ana, ben] = [
      await withNotifications(await join('ana')),
      await withNotifications(await join('ben')),
    ];
    const items = [{ to: ana.notifier.token }, { to: ben.notifier.token }];
    const ticket = randomUUID();
    await answer(
      'send',
      items,
      200,
      JSON.stringify({ data: [{ status: 'ok', id: ticket }, gone] }),
    );
    expect(await phonesOf(ana)).toHaveLength(1);
    expect(await phonesOf(ben)).toEqual([]);

    // The receipt is asked for a while later, once.
    await sql('select private.check_pushes()');
    const askedFor = () =>
      sql(`select from private.push_requests where kind = 'receipts' and items @> $1`, [
        JSON.stringify([{ id: ticket, token: ana.notifier.token }]),
      ]);
    expect(await askedFor()).toHaveLength(0);
    await sql(
      `update private.push_tickets set created_at = now() - interval '16 minutes' where id = $1`,
      [ticket],
    );
    await sql('select private.check_pushes()');
    expect(await askedFor()).toHaveLength(1);
    expect(await sql('select from private.push_tickets where id = $1', [ticket])).toHaveLength(0);
  });

  it('are dropped when the receipt says so', async () => {
    const [ana, ben] = [
      await withNotifications(await join('ana')),
      await withNotifications(await join('ben')),
    ];
    const [a, b] = [randomUUID(), randomUUID()];
    const items = [
      { id: a, token: ana.notifier.token },
      { id: b, token: ben.notifier.token },
    ];
    const data = { [a]: { status: 'ok' }, [b]: gone };
    await answer('receipts', items, 200, JSON.stringify({ data }));
    expect(await phonesOf(ana)).toHaveLength(1);
    expect(await phonesOf(ben)).toEqual([]);
  });

  it.each([
    [500, 'Internal error'],
    [200, '<html>'],
    [200, '{"errors":[{"code":"UNAUTHORIZED"}]}'],
  ])('are kept when the answer makes no sense: %i %s', async (status, body) => {
    const ben = await withNotifications(await join('ben'));
    await answer('send', [{ to: ben.notifier.token }], status, body);
    expect(await phonesOf(ben)).toHaveLength(1);
  });
});

it('nobody can register a phone without being logged in', async () => {
  const { error } = await openApp().client.rpc('register_phone', {
    p_token: 'ExponentPushToken[x]',
  });
  expect(error?.code).toBe('42501');
});
