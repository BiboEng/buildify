import type { DemoApi } from '@/api/demo/create-demo-api';

import { api as chosenApi } from '@/api';
import { outbox } from './outbox';

// The stand-in that comes with Jest returns the same id every time.
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

jest.mock('@/api', () => {
  const { createDemoApi } = jest.requireActual<typeof import('@/api/demo/create-demo-api')>(
    '@/api/demo/create-demo-api',
  );
  return { api: createDemoApi() };
});

const api = chosenApi as DemoApi;
const CHAT = 'chat:robin-tess';
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const posted = async (body: string) =>
  (await api.chats.messages(CHAT)).messages.filter((message) => message.body === body);

beforeAll(async () => {
  jest.spyOn(api.controls.backend, 'onActivity').mockImplementation(() => {});
  if (api.demoAccount) await api.auth.logIn(api.demoAccount);
});

afterEach(() => {
  api.controls.clearFaults();
  outbox.clear();
});

it('sends a message and lets go of it', async () => {
  outbox.send(CHAT, 'Hello');
  expect(outbox.getSnapshot()).toMatchObject([{ body: 'Hello', failure: null }]);
  await settle();
  expect(outbox.getSnapshot()).toEqual([]);
  expect(await posted('Hello')).toHaveLength(1);
});

it('keeps a message that failed, and posts it once when you try again', async () => {
  api.controls.fail('chats.send', 'unknown');
  outbox.send(CHAT, 'Second try');
  await settle();
  const [failed] = outbox.getSnapshot();
  expect(failed).toMatchObject({ failure: 'unknown' });
  expect(await posted('Second try')).toHaveLength(0);

  outbox.retry(failed!.id);
  outbox.retry(failed!.id);
  await settle();
  expect(outbox.getSnapshot()).toEqual([]);
  expect(await posted('Second try')).toHaveLength(1);
});

it('keeps quick messages in the order they were written', async () => {
  api.controls.setLatency(15);
  outbox.send(CHAT, 'First');
  await Promise.resolve();
  api.controls.setLatency(0);
  outbox.send(CHAT, 'Second');
  await new Promise((resolve) => setTimeout(resolve, 60));
  const { messages } = await api.chats.messages(CHAT);
  expect(messages.slice(0, 2).map(({ body }) => body)).toEqual(['Second', 'First']);
});

it('sends on its own once the connection is back', async () => {
  api.controls.setOnline(false);
  outbox.send(CHAT, 'From the basement');
  await settle();
  expect(outbox.getSnapshot()).toMatchObject([{ failure: 'offline' }]);
  api.controls.setOnline(true);
  await settle();
  expect(outbox.getSnapshot()).toEqual([]);
  expect(await posted('From the basement')).toHaveLength(1);
});

it('lets you delete a message that will not send', async () => {
  api.controls.fail('chats.send', 'not_found');
  outbox.send(CHAT, 'Never mind');
  await settle();
  outbox.discard(outbox.getSnapshot()[0]!.id);
  expect(outbox.getSnapshot()).toEqual([]);
});
