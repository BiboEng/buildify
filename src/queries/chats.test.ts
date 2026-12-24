import { InfiniteQueryObserver, QueryClient, type InfiniteData } from '@tanstack/react-query';

import { api as chosenApi } from '@/api';
import type { DemoApi } from '@/api/demo/create-demo-api';
import type { MessagePage } from '@/domain/types';

import { addSent, refreshNewest } from './chats';
import { keys } from './keys';

jest.mock('@/api', () => {
  const { createDemoApi } = jest.requireActual<typeof import('@/api/demo/create-demo-api')>(
    '@/api/demo/create-demo-api',
  );
  return { api: createDemoApi() };
});

const api = chosenApi as DemoApi;
const CHAT = 'chat:robin-tess';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const post = (id: string) => api.chats.send({ id, chatId: CHAT, body: id });

let client: QueryClient;
let stop = () => {};
/** The answer to a page is ready at once, but takes this long to arrive. */
let delay = 0;

function openChat() {
  const observer = new InfiniteQueryObserver<
    MessagePage,
    Error,
    InfiniteData<MessagePage, string | null>,
    ReturnType<typeof keys.messages>,
    string | null
  >(client, {
    queryKey: keys.messages(CHAT),
    queryFn: async ({ pageParam }) => {
      const page = await api.chats.messages(CHAT, pageParam);
      await wait(delay);
      return page;
    },
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: Infinity,
  });
  stop = observer.subscribe(() => {});
  return observer;
}

const shown = () =>
  client
    .getQueryData<InfiniteData<MessagePage>>(keys.messages(CHAT))
    ?.pages.flatMap((page) => page.messages.map(({ id }) => id)) ?? [];

beforeAll(async () => {
  jest.spyOn(api.controls.backend, 'onActivity').mockImplementation(() => {});
  if (api.demoAccount) await api.auth.logIn(api.demoAccount);
  for (let i = 0; i < 40; i++) await post(`old-${i}`);
});

beforeEach(() => {
  client = new QueryClient();
  delay = 0;
});

afterEach(() => {
  stop();
  client.clear();
});

describe('a message that comes in while older ones are loading', () => {
  it.each([
    ['sent by you', 'mine', async () => addSent(client, await post('mine'))],
    ['from a live update', 'live', () => post('live').then(() => refreshNewest(client, CHAT))],
  ])('stays in the chat (%s)', async (_from, id, arrive) => {
    const chat = openChat();
    await wait(10);
    delay = 60;
    const older = chat.fetchNextPage();
    await arrive();
    await older;
    await wait(80);
    expect(shown().filter((item) => item === id)).toEqual([id]);
    expect(shown()[0]).toBe(id);
    expect(shown()).toContain('old-0');
  });
});

it('shows a message that was sent while the chat was opening', async () => {
  delay = 40;
  openChat();
  await wait(5);
  await addSent(client, await post('early'));
  expect(shown()[0]).toBe('early');
});

it('shows a message that came in while the chat was opening', async () => {
  delay = 40;
  openChat();
  await wait(5);
  await post('early-live');
  await refreshNewest(client, CHAT);
  expect(shown()[0]).toBe('early-live');
});
