import type { Invite, PersonSummary, ProjectDetail } from '@/domain/types';

import { openSpots, roleSlots, rolesFor } from './role-slots';

const person = (name: string): PersonSummary => ({ id: name, name, photoUrl: null });
const OWNER = person('Ines Duarte');

const project = {
  roles: [
    { id: 'r1', skill: 'cad', spots: 3, filled: 1 },
    { id: 'r2', skill: 'firmware', spots: 1, filled: 1 },
    { id: 'r3', skill: 'pcb-design', spots: 1, filled: 0 },
  ],
  members: [
    { person: OWNER, isOwner: true, roleId: null },
    { person: person('Theo Lindqvist'), isOwner: false, roleId: 'r1' },
    { person: person('Jonas Weber'), isOwner: false, roleId: 'r2' },
  ],
} as unknown as ProjectDetail;

const invite = (roleId: string, name: string) => ({ roleId, to: person(name) }) as Invite;

it('hangs a tool for everyone who joined, and leaves one outline for the rest of the role', () => {
  expect(roleSlots(project, { skills: [], invites: [] })).toMatchObject([
    { skill: 'cad', state: 'hung', caption: 'Theo Lindqvist' },
    { skill: 'cad', state: 'missing', caption: '2 open spots' },
    { skill: 'firmware', state: 'hung', caption: 'Jonas Weber' },
    { skill: 'pcb-design', state: 'missing', caption: undefined },
  ]);
});

it('lights up only the open roles you could fill', () => {
  const slots = roleSlots(project, { skills: ['firmware', 'pcb-design'], invites: [] });
  expect(slots.map(({ state }) => state)).toEqual(['hung', 'missing', 'hung', 'lit']);
  expect(rolesFor(project, ['firmware', 'pcb-design'])).toBe(1);
});

it('shows the owner who is invited to an open spot', () => {
  const slots = roleSlots(project, {
    skills: [],
    invites: [invite('r1', 'Walt Ferris'), invite('r3', 'Maya Okafor'), invite('r3', 'Kit')],
  });
  expect(slots.map(({ caption }) => caption)).toEqual([
    'Theo Lindqvist',
    'Walt is invited',
    'Jonas Weber',
    '2 invited',
  ]);
});

it('does not name a teammate you cannot see', () => {
  const hidden = { ...project, members: project.members.filter(({ roleId }) => roleId !== 'r2') };
  expect(roleSlots(hidden, { skills: [], invites: [] })[2]).toMatchObject({
    skill: 'firmware',
    state: 'hung',
    caption: 'Filled',
  });
});

it('gives every place on the board its own key', () => {
  const keys = roleSlots(project, { skills: [], invites: [] }).map(({ key }) => key);
  expect(new Set(keys).size).toBe(keys.length);
});

it('counts the open spots of all roles together', () => {
  expect(openSpots(project)).toBe(3);
});
