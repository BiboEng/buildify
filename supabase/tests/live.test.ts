import { randomUUID } from 'node:crypto';

import type { RealtimeChannel } from '@supabase/supabase-js';

import type { LiveEvent } from '@/api/contract';

import { settings, sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  join,
  like,
  Listener,
  match,
  matchedOnProject,
  onAnotherPhone,
  openApp,
  roleFor,
  type Person,
} from './support/people';

afterAll(cleanUp);

const say = (person: Person, chatId: string, body: string) =>
  person.api.chats.send({ id: randomUUID(), chatId, body });

/** Long enough for a note to arrive if there was one. */
const quietMoment = () => new Promise((resolve) => setTimeout(resolve, 400));

const has = (type: LiveEvent['type']) => (events: LiveEvent[]) =>
  events.some((event) => event.type === type);

/** Kinds of events, each once, in the order of the alphabet. */
const kinds = (listener: Listener) => [...new Set(listener.events.map(({ type }) => type))].sort();

/** An owner, a member and a second member of one team, all listening. */
async function listeningTeam() {
  const { ana, ben, project, match: withBen } = await matchedOnProject();
  const cy = await join('cy');
  const withCy = await match(ana, cy, project.id);
  await addToTeam(ana, ben, withBen.id, roleFor(project, 'cad'));
  await addToTeam(ana, cy, withCy.id, roleFor(project, 'firmware'));
  const [forAna, forBen, forCy] = await Promise.all([ana, ben, cy].map(Listener.on));
  await quietMoment();
  [forAna, forBen, forCy].forEach((listener) => listener!.clear());
  return {
    ana,
    ben,
    cy,
    project,
    withBen,
    withCy,
    forAna: forAna!,
    forBen: forBen!,
    forCy: forCy!,
  };
}

describe('live updates', () => {
  it('say that a message arrived and in which chat, and nothing else', async () => {
    const { ana, ben, match: made } = await matchedOnProject();
    const [forAna, forBen] = await Promise.all([Listener.on(ana), Listener.on(ben)]);
    const raw: unknown[] = [];
    ben.client.realtime.getChannels()[0]!.on('broadcast', { event: '*' }, (note) => raw.push(note));
    await say(ana, made.chatId, 'The code is 1234.');
    await Promise.all([forAna.until(has('message')), forBen.until(has('message'))]);
    const event = { type: 'message', chatId: made.chatId };
    // Also for the sender, who may have the app open on another phone.
    expect([forAna.events, forBen.events]).toEqual([[event], [event]]);
    expect(JSON.stringify(raw)).toContain(made.chatId);
    expect(JSON.stringify(raw)).not.toMatch(/1234|ana/);
  });

  it('reach every phone someone is logged in on', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const tablet = await onAnotherPhone(ben);
    const listeners = await Promise.all([Listener.on(ben), Listener.on(tablet)]);
    await match(ana, ben);
    await Promise.all(listeners.map((listener) => listener.until(has('chats'))));
  });

  it('come with a match, but never with a like or a pass', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const [forAna, forBen] = await Promise.all([Listener.on(ana), Listener.on(ben)]);
    await like(ana, ben.id);
    await quietMoment();
    expect([forAna.events, forBen.events]).toEqual([[], []]);
    await like(ben, ana.id);
    await Promise.all([forAna.until(has('chats')), forBen.until(has('chats'))]);
  });

  it('follow an invite from being sent to being answered', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const [forAna, forBen] = await Promise.all([Listener.on(ana), Listener.on(ben)]);
    const roleId = roleFor(project, 'cad');
    const invite = await ana.api.teams.invite({ matchId: made.id, roleId });
    await Promise.all([forAna.until(has('invites')), forBen.until(has('invites'))]);
    [forAna, forBen].forEach((listener) => listener.clear());
    await ben.api.teams.answer(invite.id, true);
    for (const listener of [forAna, forBen]) {
      await listener.until(
        (events) => has('invites')(events) && has('project')(events) && has('chats')(events),
      );
      expect(listener.events).toContainEqual({ type: 'project', projectId: project.id });
    }
  });

  it('tell the whole team when the project changes', async () => {
    const { ana, project, forAna, forBen, forCy } = await listeningTeam();
    await ana.api.projects.setStatus(project.id, 'paused');
    for (const listener of [forAna, forBen, forCy]) {
      await listener.until(has('project'));
      expect(listener.events).toEqual([{ type: 'project', projectId: project.id }]);
    }
  });

  it('stop for someone the moment they leave, without them reconnecting', async () => {
    const { ana, ben, project, forAna, forBen, forCy } = await listeningTeam();
    await ben.api.teams.leave(project.id);
    // Everyone hears about that, Ben too, because the group chat is gone from his list.
    await Promise.all([forAna, forBen, forCy].map((listener) => listener.until(has('chats'))));
    await quietMoment();
    [forAna, forBen, forCy].forEach((listener) => listener.clear());

    await say(ana, project.teamChatId!, 'Now that Ben is gone');
    await ana.api.projects.setStatus(project.id, 'paused');
    await Promise.all([forAna.until(has('project')), forCy.until(has('project'))]);
    await quietMoment();
    expect(kinds(forCy)).toEqual(['message', 'project']);
    expect(forBen.events).toEqual([]);
  });

  it('do not pass between two people who blocked each other', async () => {
    const { ana, ben, cy, project, forAna, forBen, forCy } = await listeningTeam();
    await ben.api.safety.block(cy.id);
    // Both have to load the group chat again, because each other's messages disappear from it.
    await Promise.all([forBen.until(has('chats')), forCy.until(has('chats'))]);
    await quietMoment();
    [forAna, forBen, forCy].forEach((listener) => listener.clear());

    await say(cy, project.teamChatId!, 'Can you hear me, Ben?');
    await Promise.all([forAna.until(has('message')), forCy.until(has('message'))]);
    await quietMoment();
    expect(forBen.events).toEqual([]);

    // With the owner it is more than that: Ben is off the team and hears nothing from it again.
    await ana.api.safety.block(ben.id);
    await forBen.until((events) => has('chats')(events) && has('project')(events));
    await quietMoment();
    forBen.clear();
    await say(ana, project.teamChatId!, 'Quiet, is it not?');
    await quietMoment();
    expect(forBen.events).toEqual([]);
  });

  it('tell people when someone they know deletes their account', async () => {
    const { ana, ben, project, forBen, forCy } = await listeningTeam();
    await ben.api.auth.deleteAccount();
    await forCy.until((events) => has('project')(events) && has('chats')(events));
    forCy.clear();
    await ana.api.auth.deleteAccount();
    await forCy.until((events) => has('project')(events) && has('chats')(events));
    expect(forCy.events).toContainEqual({ type: 'project', projectId: project.id });
    expect(forBen.events.filter(({ type }) => type === 'message')).toEqual([]);
  });
});

describe('the connection', () => {
  it('says so when it is back after a drop, and works again', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { chatId } = await match(ana, ben);
    const forBen = await Listener.on(ben);
    ben.phone.dropConnection();
    await forBen.until(has('reconnected'));
    forBen.clear();
    await say(ana, chatId, 'Still there?');
    await forBen.until(has('message'));
  });

  it.each(['goes offline', 'is in the background'])(
    'is closed while the phone %s, and opened again afterwards',
    async (what) => {
      const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
      const { chatId } = await match(ana, ben);
      const forBen = await Listener.on(ben);
      const set = (isOn: boolean) =>
        what === 'goes offline' ? ben.phone.setOnline(isOn) : ben.phone.setActive(isOn);

      set(false);
      await quietMoment();
      expect(ben.client.realtime.isConnected()).toBe(false);
      await say(ana, chatId, 'Are you there?');
      await quietMoment();
      expect(forBen.events).toEqual([]);

      set(true);
      await forBen.until(has('reconnected'));
      forBen.clear();
      await say(ana, chatId, 'And now?');
      await forBen.until(has('message'));
    },
  );

  it('survives flipping back and forth quickly', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { chatId } = await match(ana, ben);
    const forBen = await Listener.on(ben);
    for (let i = 0; i < 5; i++) {
      ben.phone.setActive(false);
      ben.phone.setActive(true);
      ben.phone.setOnline(false);
      await new Promise((resolve) => setTimeout(resolve, i * 20));
      ben.phone.setOnline(true);
    }
    await quietMoment();
    await say(ana, chatId, 'Dizzy yet?');
    await forBen.until(has('message'));
    expect(ben.client.realtime.getChannels()).toHaveLength(1);
  });

  it('opens again after the server closes the channel', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { chatId } = await match(ana, ben);
    const forBen = await Listener.on(ben);
    // What the server sends when it ends a channel, for example because a token ran out.
    const { topic } = ben.client.realtime.getChannels()[0]!;
    ben.phone.receive(JSON.stringify([null, null, topic, 'phx_close', {}]));
    expect(ben.client.realtime.getChannels()).toEqual([]);
    await forBen.until(has('reconnected'));
    forBen.clear();
    await say(ana, chatId, 'Hello again');
    await forBen.until(has('message'));
  });

  it('follows whoever is logged in, and stops when nobody is', async () => {
    const [ana, ben, cy] = await Promise.all([join('ana'), join('ben'), join('cy')]);
    const withBen = await match(ana, ben);
    const withCy = await match(ana, cy);
    const { api, client, phone } = openApp();
    const shared: Person = { ...ben, api, client, phone };
    await api.auth.logIn({ email: ben.email, password: 'password-1' });
    const asBen = await Listener.on(shared);
    asBen.close();
    await api.auth.logOut();
    await api.auth.logIn({ email: cy.email, password: 'password-1' });
    const asCy = await Listener.on({ ...shared, id: cy.id });

    await say(ana, withBen.chatId, 'For Ben');
    await say(ana, withCy.chatId, 'For Cy');
    await asCy.until(has('message'));
    await quietMoment();
    expect(asCy.events).toEqual([{ type: 'message', chatId: withCy.chatId }]);
    expect(asBen.events).toEqual([]);
    asCy.close();
    await quietMoment();
    expect(client.realtime.getChannels()).toEqual([]);
    expect(client.realtime.isConnected()).toBe(false);
  });
});

describe("someone else's channel", () => {
  const joinChannel = async (
    { client }: Pick<Person, 'client'>,
    topic: string,
    isPrivate: boolean,
  ): Promise<{ status: string; channel: RealtimeChannel; heard: unknown[] }> => {
    await client.realtime.setAuth();
    const heard: unknown[] = [];
    const channel = client.channel(topic, { config: { private: isPrivate } });
    channel.on('broadcast', { event: '*' }, (note) => heard.push(note));
    const status = await new Promise<string>((resolve) => channel.subscribe(resolve));
    // It would keep trying otherwise.
    if (status !== 'SUBSCRIBED') await client.removeChannel(channel);
    return { status, channel, heard };
  };

  it('cannot be joined, by anyone', async () => {
    const [ana, mallory] = await Promise.all([join('ana'), join('mallory')]);
    const topics = [`user:${ana.id}`, `user:${ana.id.toUpperCase()}`, 'user:', 'user:*', '*'];
    // Each over a connection of its own, because Realtime takes five seconds to say no.
    const refused = await Promise.all([
      ...topics.map(async (topic) => joinChannel(await onAnotherPhone(mallory), topic, true)),
      joinChannel(openApp(), `user:${ana.id}`, true),
    ]);
    expect(refused.map(({ status }) => status)).toEqual(refused.map(() => 'CHANNEL_ERROR'));
    const own = await joinChannel(mallory, `user:${mallory.id}`, true);
    expect(own.status).toBe('SUBSCRIBED');
  });

  it('gives nothing away to someone who joins a public channel with the same name', async () => {
    const [ana, ben, mallory] = await Promise.all([join('ana'), join('ben'), join('mallory')]);
    const { chatId } = await match(ana, ben);
    const forBen = await Listener.on(ben);
    const { heard } = await joinChannel(mallory, `user:${ben.id}`, false);
    await say(ana, chatId, 'Private');
    await forBen.until(has('message'));
    await quietMoment();
    expect(heard).toEqual([]);
  });

  it('cannot be written to, over the socket or over HTTP', async () => {
    const [ben, mallory] = await Promise.all([join('ben'), join('mallory')]);
    const forBen = await Listener.on(ben);
    const fake = { type: 'project', projectId: randomUUID() };
    const topic = `user:${ben.id}`;

    const { channel } = await joinChannel(mallory, topic, false);
    await channel.send({ type: 'broadcast', event: 'change', payload: fake });
    const token = (await mallory.client.auth.getSession()).data.session!.access_token;
    for (const isPrivate of [true, false]) {
      const message = { topic, event: 'change', payload: fake, private: isPrivate };
      await fetch(`${settings.url}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: {
          apikey: settings.publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ messages: [message] }),
      });
    }
    // Not even Ben can, on the channel he is allowed to listen to.
    const own = ben.client.realtime.getChannels()[0]!;
    await own.send({ type: 'broadcast', event: 'change', payload: fake });
    await quietMoment();
    expect(forBen.events).toEqual([]);
  });

  it('has one rule for listening and none for sending', async () => {
    const policies = await sql(
      `select polcmd as command, polroles::regrole[]::text as roles from pg_policy
       where polrelid = 'realtime.messages'::regclass`,
    );
    expect(policies).toEqual([{ command: 'r', roles: '{authenticated}' }]);
  });
});

it('keeps a project out of the updates of people who only looked at it', async () => {
  const ana = await join('ana');
  const project = await ana.api.projects.create(arm);
  const looker = await join('looker');
  await looker.api.projects.get(project.id);
  const forLooker = await Listener.on(looker);
  await ana.api.projects.setStatus(project.id, 'paused');
  await quietMoment();
  expect(forLooker.events).toEqual([]);
});
