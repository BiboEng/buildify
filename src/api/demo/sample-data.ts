import type { InterestId, SkillId } from '@/domain/skills';
import type { Intent, ProjectStage } from '@/domain/types';

import type { Store } from './store';

/**
 * Made-up people and projects for the demo. Photos are CC0, see `assets/demo/CREDITS.md`.
 */

export const DEMO_LOGIN = { email: 'robin@example.com', password: 'workshop-demo' };

interface SamplePerson {
  id: string;
  name: string;
  bio: string;
  city: string;
  school: string | null;
  skills: SkillId[];
  interests: InterestId[];
  hoursPerWeek: number;
  githubUrl?: string;
  portfolioUrls?: string[];
  intent: Intent;
}

interface SampleProject {
  id: string;
  ownerId: string;
  title: string;
  pitch: string;
  description: string;
  stage: ProjectStage;
  /** Null for a remote project. */
  city: string | null;
  school: string | null;
  links: string[];
  roles: [skill: SkillId, spots: number][];
}

const PEOPLE: SamplePerson[] = [
  {
    id: 'robin',
    name: 'Robin Vale',
    bio: 'I build small web tools for people on my street. Happiest with a whiteboard and a deadline.',
    city: 'Toronto',
    school: 'Toronto Metropolitan University',
    skills: ['web', 'backend', 'ui-design'],
    interests: ['local-community', 'repair', 'open-source', 'cycling'],
    hoursPerWeek: 8,
    githubUrl: 'https://github.com/example',
    portfolioUrls: ['https://example.com'],
    intent: 'both',
  },
  {
    id: 'maya',
    name: 'Maya Okafor',
    bio: 'I lay out small circuit boards. I would rather chase a short than sit in a meeting.',
    city: 'Toronto',
    school: 'Toronto Metropolitan University',
    skills: ['pcb-design', 'circuit-design', 'soldering', 'firmware'],
    interests: ['robots', 'music-making', 'open-source', 'repair'],
    hoursPerWeek: 8,
    githubUrl: 'https://github.com/example',
    intent: 'looking',
  },
  {
    id: 'theo',
    name: 'Theo Lindqvist',
    bio: 'Mechanical student. Give me a bracket that keeps snapping and I will find out why.',
    city: 'Montreal',
    school: 'McGill University',
    skills: ['cad', 'mechanical-design', '3d-printing'],
    interests: ['robots', 'space', 'outdoors'],
    hoursPerWeek: 12,
    portfolioUrls: ['https://example.com/theo'],
    intent: 'looking',
  },
  {
    id: 'elena',
    name: 'Elena Marsh',
    bio: 'I run community events and I am good at getting shy ideas in front of real people.',
    city: 'Toronto',
    school: null,
    skills: ['project-management', 'events', 'fundraising', 'copywriting'],
    interests: ['local-community', 'education', 'food'],
    hoursPerWeek: 6,
    intent: 'looking',
  },
  {
    id: 'omar',
    name: 'Omar Reyes',
    bio: 'Joiner by day. I make furniture and amps in a shared garage with bad heating.',
    city: 'Toronto',
    school: null,
    skills: ['woodworking', 'machining', 'product-design'],
    interests: ['music-making', 'repair', 'retro-tech'],
    hoursPerWeek: 10,
    intent: 'has_project',
  },
  {
    id: 'kit',
    name: 'Kit Adeyemi',
    bio: 'Illustrator who keeps ending up on game jams. I draw fast and answer messages slowly.',
    city: 'Vancouver',
    school: 'Emily Carr University',
    skills: ['illustration', 'graphic-design', 'social-media'],
    interests: ['games', 'art', 'books', 'cycling'],
    hoursPerWeek: 5,
    portfolioUrls: ['https://example.com/kit'],
    intent: 'looking',
  },
  {
    id: 'jonas',
    name: 'Jonas Weber',
    bio: 'Embedded developer. I like things with batteries that have to last a whole winter.',
    city: 'Montreal',
    school: 'McGill University',
    skills: ['firmware', 'sensors', 'robotics'],
    interests: ['cycling', 'climate', 'outdoors'],
    hoursPerWeek: 7,
    githubUrl: 'https://github.com/example',
    intent: 'both',
  },
  {
    id: 'tess',
    name: 'Tess Moreau',
    bio: 'Mobile developer. I care about apps that still work in a basement with one bar of signal.',
    city: 'Toronto',
    school: null,
    skills: ['mobile', 'backend', 'user-research'],
    interests: ['local-community', 'accessibility', 'food'],
    hoursPerWeek: 9,
    githubUrl: 'https://github.com/example',
    intent: 'looking',
  },
  {
    id: 'dana',
    name: 'Dana Whitlock',
    bio: 'Data person at a parks charity. Ask me about soil moisture, or do not and I will tell you.',
    city: 'Toronto',
    school: 'University of Toronto',
    skills: ['data-analysis', 'sensors', 'technical-writing'],
    interests: ['climate', 'gardening', 'education'],
    hoursPerWeek: 6,
    intent: 'both',
  },
  {
    id: 'walt',
    name: 'Walt Ferris',
    bio: 'Retired machinist with a full workshop and more time than ideas.',
    city: 'Halifax',
    school: null,
    skills: ['machining', 'welding', 'woodworking'],
    interests: ['repair', 'retro-tech', 'outdoors'],
    hoursPerWeek: 20,
    intent: 'looking',
  },
  {
    id: 'ines',
    name: 'Ines Duarte',
    bio: 'I lead the arm on our rover team. We have a lot of heart and a wobbly wrist joint.',
    city: 'Montreal',
    school: 'McGill University',
    skills: ['robotics', 'project-management'],
    interests: ['robots', 'space', 'education'],
    hoursPerWeek: 15,
    intent: 'has_project',
  },
  {
    id: 'nora',
    name: 'Nora Byrne',
    bio: 'I write puzzles and small stories, and I want to make a game that fits on one screen.',
    city: 'Halifax',
    school: 'Dalhousie University',
    skills: ['game-dev', 'copywriting', 'sound-design'],
    interests: ['games', 'books', 'film'],
    hoursPerWeek: 10,
    intent: 'both',
  },
  {
    id: 'marc',
    name: 'Marc Tremblay',
    bio: 'Synth repairs on weekends. I can explain a filter circuit using only hand gestures.',
    city: 'Montreal',
    school: null,
    skills: ['circuit-design', 'soldering', 'music'],
    interests: ['music-making', 'retro-tech', 'open-source'],
    hoursPerWeek: 6,
    intent: 'both',
  },
  {
    id: 'sam',
    name: 'Sam Whitfield',
    bio: 'I sew technical clothing for people the big brands do not make sizes for.',
    city: 'Vancouver',
    school: 'Emily Carr University',
    skills: ['sewing', 'product-design'],
    interests: ['fashion', 'accessibility', 'cycling'],
    hoursPerWeek: 8,
    intent: 'has_project',
  },
];

const PROJECTS: SampleProject[] = [
  {
    id: 'rover-arm',
    ownerId: 'ines',
    title: 'Rover arm that can hold an egg',
    pitch: 'Our rover drives fine. Now it needs an arm gentle enough to pick up a soil tube.',
    description:
      'We are a student rover team with a working base and a gripper that crushes everything it touches.\n\nThe plan is a five-joint arm with force feedback, ready for a field test in May. We meet on Tuesday evenings and there is always food.',
    stage: 'prototype',
    city: 'Montreal',
    school: 'McGill University',
    links: ['https://github.com/example/rover-arm'],
    roles: [
      ['cad', 2],
      ['firmware', 1],
      ['pcb-design', 1],
    ],
  },
  {
    id: 'tool-library',
    ownerId: 'robin',
    title: 'Street tool library',
    pitch: 'One street, forty drills, all used twice a year. Let people borrow them instead.',
    description:
      'A small app where neighbours list tools and book them for a weekend. Twelve households are testing it with a spreadsheet and it is already chaos, which is a good sign.\n\nNext up is a proper booking flow and a lock box that opens from your phone.',
    stage: 'in_progress',
    city: 'Toronto',
    school: null,
    links: ['https://github.com/example/tool-library', 'https://example.com/tools'],
    roles: [
      ['mobile', 1],
      ['sensors', 1],
      ['copywriting', 1],
    ],
  },
  {
    id: 'greenhouse',
    ownerId: 'dana',
    title: 'Greenhouse that texts you',
    pitch:
      'The community greenhouse cooks itself every July. A few sensors would save the tomatoes.',
    description:
      'Temperature and soil sensors in a volunteer-run greenhouse, with a page anyone can check and a text when something is wrong.\n\nThe sensors are chosen and two are running. We need a web page people can actually read and someone to write the guide for volunteers.',
    stage: 'in_progress',
    city: 'Toronto',
    school: 'University of Toronto',
    links: ['https://example.com/greenhouse'],
    roles: [
      ['web', 1],
      ['ui-design', 1],
      ['technical-writing', 1],
      ['soldering', 1],
    ],
  },
  {
    id: 'winter-light',
    ownerId: 'jonas',
    title: 'Bike light for real winters',
    pitch: 'Bike lights die at minus fifteen. I want one that lasts from November to March.',
    description:
      'A rear light that runs on a cell that does not mind the cold and gets brighter when you brake. The firmware works on a dev board taped to my seat post.\n\nIt needs a real circuit board and a case that keeps road salt out.',
    stage: 'prototype',
    city: 'Montreal',
    school: null,
    links: ['https://github.com/example/winter-light'],
    roles: [
      ['pcb-design', 1],
      ['cad', 1],
      ['photography', 1],
    ],
  },
  {
    id: 'pedalboard',
    ownerId: 'omar',
    title: 'Flat-pack pedalboard',
    pitch: 'A guitar pedalboard cut from one sheet of plywood, with no screws and no glue.',
    description:
      'Seven versions so far and the last one survived a drummer standing on it. I can cut fifty in a weekend.\n\nI need someone to build a simple shop page, and photos that show how it goes together.',
    stage: 'prototype',
    city: 'Toronto',
    school: null,
    links: ['https://example.com/pedalboard'],
    roles: [
      ['web', 1],
      ['photography', 1],
      ['graphic-design', 1],
    ],
  },
  {
    id: 'one-screen',
    ownerId: 'nora',
    title: 'A mystery on one screen',
    pitch: 'A detective game where the whole case is a single drawing you look at more closely.',
    description:
      'Think of a busy picture book page where every object is a clue. The story and the logic are written and there is a playable grey-box version.\n\nIt needs an illustrator more than anything, and later someone who can help people hear about it.',
    stage: 'in_progress',
    city: null,
    school: null,
    links: ['https://example.com/one-screen'],
    roles: [
      ['illustration', 1],
      ['ui-design', 1],
      ['marketing', 1],
    ],
  },
  {
    id: 'pocket-synth',
    ownerId: 'marc',
    title: 'Synth kit for beginners',
    pitch: 'A pocket synth you solder yourself in one evening, with a manual that makes sense.',
    description:
      'The circuit is done and sounds good. The parts cost less than a takeaway.\n\nWhat is missing is everything around it: the manual, the box, and a few first patches that make people grin.',
    stage: 'launched',
    city: null,
    school: null,
    links: ['https://github.com/example/pocket-synth', 'https://example.com/synth'],
    roles: [
      ['technical-writing', 1],
      ['illustration', 1],
      ['sound-design', 1],
      ['firmware', 1],
    ],
  },
  {
    id: 'one-hand-jacket',
    ownerId: 'sam',
    title: 'A jacket you can zip with one hand',
    pitch: 'Most zips need two good hands. I am sewing a cycling jacket that needs one.',
    description:
      'Magnetic closures, tested by five riders who cannot use a normal zip. The second version is on my sewing table.\n\nI would love help measuring how people actually reach and pull, and a short film that shows it working.',
    stage: 'idea',
    city: 'Vancouver',
    school: null,
    links: [],
    roles: [
      ['user-research', 1],
      ['video-editing', 1],
      ['3d-printing', 1],
    ],
  },
];

type Line = [senderId: string, minutesAgo: number, body: string];

const HOUR = 60;
const DAY = 24 * HOUR;

/** Long enough that older messages have to be loaded as you scroll up. */
const ROBIN_AND_TESS: Line[] = [
  ['tess', 9 * DAY, 'Hi Robin! The tool library sounds like something my building needs too.'],
  ['robin', 9 * DAY - 6, 'Ha, everyone says that and then admits they own three drills.'],
  ['tess', 9 * DAY - 9, 'Two. One is my sister’s.'],
  ['robin', 9 * DAY - 12, 'What have you worked on before?'],
  [
    'tess',
    9 * DAY - 15,
    'Mostly apps for field staff. People in tunnels, on farms, that kind of thing.',
  ],
  ['tess', 9 * DAY - 16, 'So a lot of making things work offline.'],
  ['robin', 9 * DAY - 20, 'That is exactly the bit I have been avoiding.'],
  ['tess', 9 * DAY - 22, 'It is the fun bit!'],
  ['robin', 8 * DAY, 'I tidied the repo last night. The booking code is in one place now.'],
  ['tess', 8 * DAY - 30, 'Had a look. What happens if two people book the same ladder?'],
  ['robin', 8 * DAY - 41, 'They both get it and then they have a conversation on the pavement.'],
  ['tess', 8 * DAY - 44, 'Bold.'],
  ['robin', 8 * DAY - 50, 'I would like it to be less bold.'],
  ['tess', 7 * DAY, 'I sketched a booking screen on the bus. One tool, one week, tap the days.'],
  ['robin', 7 * DAY - 15, 'Yes. No calendar with tiny numbers, please.'],
  ['tess', 7 * DAY - 18, 'Big days only. Promise.'],
  [
    'robin',
    7 * DAY - 25,
    'Could we show who has it right now? People want to know whose door to knock on.',
  ],
  ['tess', 7 * DAY - 31, 'First name and house number, only for people on the street?'],
  ['robin', 7 * DAY - 33, 'Perfect.'],
  ['tess', 6 * DAY, 'It runs on my phone. It is ugly but it books a ladder.'],
  ['robin', 6 * DAY - 10, 'Send it over, I will try it on Mrs Ito. She has opinions.'],
  ['tess', 6 * DAY - 14, 'Good. I want the opinions.'],
  ['robin', 5 * DAY, 'Mrs Ito wants to be able to say no to people.'],
  ['tess', 5 * DAY - 7, 'Fair. A request she can accept, then?'],
  ['robin', 5 * DAY - 9, 'Yes. And a way to say the saw is blunt.'],
  ['tess', 4 * DAY, 'Requests work now. The blunt saw is a note on the tool.'],
  [
    'robin',
    4 * DAY - 22,
    'You are quick! I sent you an invite so you are on the project properly.',
  ],
  ['tess', 4 * DAY - 25, 'Accepted. I am officially a tool person.'],
  [
    'robin',
    3 * DAY,
    'Do you know anyone who has done a lock box? The key under the plant pot is not going to scale.',
  ],
  ['tess', 3 * DAY - 12, 'Not yet. Someone who knows sensors would get it, I think.'],
  ['robin', 3 * DAY - 15, 'I opened a role for it.'],
  ['tess', 2 * DAY, 'Twelve households, forty-one tools. I counted.'],
  ['robin', 2 * DAY - 40, 'And how many ladders?'],
  ['tess', 2 * DAY - 42, 'Nine. This street is terrified of being short.'],
  ['robin', DAY, 'Are you free on Thursday to go through the feedback?'],
  ['tess', DAY - 35, 'After six works. I will bring the list.'],
];

const TOOL_LIBRARY_TEAM: Line[] = [
  ['robin', 4 * DAY - 26, 'Welcome Tess! This is where we keep track of things.'],
  ['tess', 4 * DAY - 28, 'Hello, future teammates. I promise it is not only ladders.'],
  ['robin', 2 * DAY, 'Next: booking requests on Android, then the lock box.'],
  [
    'tess',
    5 * HOUR,
    'Android requests are done. I tested them in the basement and they went through later on their own.',
  ],
];

const ROBIN_AND_KIT: Line[] = [
  [
    'kit',
    7 * HOUR,
    'Hey! Your bio says local community. Do you know the swap shelf outside the library?',
  ],
  ['kit', 7 * HOUR - 1, 'I keep wanting to draw a map of all of them.'],
];

const ROBIN_AND_OMAR: Line[] = [
  ['omar', 2 * DAY, 'Thanks for the like. Can you really build a shop page in a weekend?'],
  ['robin', 2 * DAY - 34, 'A simple one, yes. One product, one button. How do you ship them?'],
  ['omar', 2 * DAY - 50, 'In a flat box that I also cut myself. I may have a problem.'],
  ['omar', 3 * HOUR, 'I sent you an invite for the web role. No rush.'],
];

/** Fills an empty store. `images` maps a person or project id to a picture. */
export function addSampleData(
  store: Store,
  { now, images }: { now: number; images: Record<string, string> },
): void {
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

  PEOPLE.forEach((person, index) => {
    const isSample = person.id !== 'robin';
    store.users.push({
      id: person.id,
      email: isSample ? `${person.id}@sample.invalid` : DEMO_LOGIN.email,
      password: isSample ? '' : DEMO_LOGIN.password,
      isSample,
    });
    store.profiles.push({
      githubUrl: null,
      portfolioUrls: [],
      ...person,
      photoUrl: images[person.id] ?? null,
      onboardingStep: null,
      hasConfirmedAge: true,
      createdAt: ago(30 * DAY + index * HOUR),
    });
  });

  PROJECTS.forEach(({ roles, city, ...project }, index) => {
    const createdAt = ago(14 * DAY + index * HOUR);
    store.projects.push({
      ...project,
      city,
      isRemote: city === null,
      coverUrl: images[project.id] ?? null,
      status: 'open',
      roles: roles.map(([skill, spots]) => ({ id: `${project.id}:${skill}`, skill, spots })),
      createdAt,
    });
    store.members.push({
      projectId: project.id,
      personId: project.ownerId,
      roleId: null,
      joinedAt: createdAt,
    });
    store.chats.push({ id: `team:${project.id}`, matchId: null, projectId: project.id, createdAt });
  });

  const addMatch = (a: string, b: string, projectId: string | null, minutesAgo: number) => {
    const createdAt = ago(minutesAgo);
    const people: [string, string] = a < b ? [a, b] : [b, a];
    const id = `match:${people.join('-')}`;
    store.matches.push({ id, people, projectId, createdAt, endedAt: null, unseenBy: null });
    store.chats.push({ id: `chat:${people.join('-')}`, matchId: id, projectId: null, createdAt });
    for (const [actorId, targetId] of [
      [a, b],
      [b, a],
    ] as const) {
      store.swipes.push({ actorId, targetId, projectId, direction: 'like', createdAt });
    }
  };
  const addLines = (chatId: string, lines: Line[]) => {
    lines.forEach(([senderId, minutesAgo, body], index) => {
      store.messages.push({
        id: `${chatId}:${index}`,
        chatId,
        senderId,
        body,
        createdAt: ago(minutesAgo),
      });
    });
  };

  addMatch('robin', 'tess', 'tool-library', 9 * DAY + 20);
  addMatch('robin', 'kit', null, 8 * HOUR);
  addMatch('robin', 'omar', 'pedalboard', 2 * DAY + 30);
  addMatch('robin', 'walt', null, 40);
  addLines('chat:robin-tess', ROBIN_AND_TESS);
  addLines('chat:kit-robin', ROBIN_AND_KIT);
  addLines('chat:omar-robin', ROBIN_AND_OMAR);
  addLines('team:tool-library', TOOL_LIBRARY_TEAM);

  // Waiting for Robin to like them back, so the demo account can have its own match moments.
  for (const [actorId, projectId] of [
    ['dana', 'greenhouse'],
    ['maya', null],
    ['jonas', 'tool-library'],
  ] as const) {
    const createdAt = ago(DAY);
    store.swipes.push({ actorId, targetId: 'robin', projectId, direction: 'like', createdAt });
  }

  store.members.push({
    projectId: 'tool-library',
    personId: 'tess',
    roleId: 'tool-library:mobile',
    joinedAt: ago(4 * DAY - 24),
  });
  store.invites.push({
    id: 'invite:omar-robin',
    projectId: 'pedalboard',
    roleId: 'pedalboard:web',
    matchId: 'match:omar-robin',
    fromId: 'omar',
    toId: 'robin',
    status: 'pending',
    createdAt: ago(3 * HOUR + 1),
  });

  store.reads.set('chat:robin-tess:robin', ago(HOUR));
  store.reads.set('chat:omar-robin:robin', ago(HOUR));
  store.reads.set('team:tool-library:robin', ago(DAY));
}
