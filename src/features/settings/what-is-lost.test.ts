import type { Chat, MyProject } from '@/domain/types';

import { whatIsLost } from './what-is-lost';

const project = (title: string, isOwner: boolean, memberCount: number) =>
  ({ title, isOwner, memberCount }) as MyProject;
const chat = (kind: Chat['kind']) => ({ kind }) as Chat;

it('names your projects and says who else loses them', () => {
  const losses = whatIsLost(
    [project('Arm', true, 3), project('Lamp', true, 1), project('Boat', false, 4)],
    [chat('direct'), chat('direct'), chat('team')],
  );
  expect(losses.map(({ title, detail }) => [title, detail])).toEqual([
    ['Your profile and your photo', undefined],
    ['Your projects and their team chats', 'Arm, Lamp. 2 other people lose it too.'],
    ['Your place on the team', 'Boat'],
    ['Your 2 matches and every message you wrote', undefined],
  ]);
});

it('leaves out what someone new does not have', () => {
  expect(whatIsLost([], []).map(({ title }) => title)).toEqual([
    'Your profile and your photo',
    'Every message you wrote',
  ]);
});

it('still warns about projects and teams when they could not be loaded', () => {
  const titles = whatIsLost(undefined, []).map(({ title }) => title);
  expect(titles).toContain('Your projects and their team chats');
  expect(titles).toContain('Your place on every team you joined');
});

it.each([
  [1, 'Arm. Nobody else is on it yet.'],
  [2, 'Arm. One other person loses it too.'],
])('counts a team of %i', (memberCount, detail) => {
  expect(whatIsLost([project('Arm', true, memberCount)], [])[1]).toMatchObject({ detail });
});
