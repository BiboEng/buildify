import { randomUUID } from 'node:crypto';

import { SESSION_KEY } from '@/api/supabase/platform';
import type { Session } from '@/domain/types';
import { ApiError } from '@/domain/errors';
import { LIMITS } from '@/domain/validation';

import { sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  emailTo,
  expectError,
  join,
  like,
  match,
  matchedOnProject,
  openApp,
  onAnotherPhone,
  PASSWORD,
  roleFor,
  signUp,
  type Person,
} from './support/people';

afterAll(cleanUp);

describe('signing up', () => {
  it('creates an account with an empty profile, and says when the person confirmed their age', async () => {
    const ana = await signUp('ana');
    expect(await ana.api.auth.getSession()).toEqual({ userId: ana.id, email: ana.email });
    expect(await ana.api.profiles.me()).toEqual({
      id: ana.id,
      name: '',
      photoUrl: null,
      bio: '',
      school: null,
      city: '',
      skills: [],
      interests: [],
      hoursPerWeek: 5,
      githubUrl: null,
      portfolioUrls: [],
      intent: 'looking',
      onboardingStep: 'about',
      hasConfirmedAge: true,
    });
    const [saved] = await sql(
      'select adult_confirmed_at is not null as confirmed from profiles where id = $1',
      [ana.id],
    );
    expect(saved).toEqual({ confirmed: true });
  });

  it.each([undefined, {}, { is_adult: false }, { is_adult: 'yes' }, { is_adult: null }])(
    'creates no account at all without confirming you are 18 or older (%p)',
    async (data) => {
      const email = `young-${randomUUID()}@example.com`;
      const { client } = openApp();
      const answer = await client.auth.signUp({ email, password: PASSWORD, options: { data } });
      expect(answer.error).not.toBeNull();
      expect(answer.data.session).toBeNull();
      expect(await sql('select id from auth.users where email = $1', [email])).toEqual([]);
    },
  );

  it('refuses a taken email and a password that is too short', async () => {
    const ana = await signUp('ana');
    const { api } = openApp();
    const input = { password: PASSWORD, isAdult: true } as const;
    await expectError(api.auth.signUp({ ...input, email: ana.email }), 'email_taken');
    await expectError(
      api.auth.signUp({ ...input, email: `${randomUUID()}@example.com`, password: 'short' }),
      'weak_password',
    );
    expect(await api.auth.getSession()).toBeNull();
  });
});

describe('logging in and out', () => {
  it('refuses a wrong password and an unknown email in the same way', async () => {
    const ana = await signUp('ana');
    const { api } = openApp();
    const attempts = [
      { email: ana.email, password: 'not-the-password' },
      { email: `${randomUUID()}@example.com`, password: PASSWORD },
    ];
    for (const attempt of attempts) await expectError(api.auth.logIn(attempt), 'wrong_password');
  });

  it('reports logging in and out once each, and nothing at the start', async () => {
    const ana = await signUp('ana');
    const { api, client } = openApp();
    const heard: (Session | null)[] = [];
    const stop = api.auth.onChange((session) => heard.push(session));
    expect(await api.auth.getSession()).toBeNull();
    expect(heard).toEqual([]);

    await api.auth.logIn({ email: ana.email, password: PASSWORD });
    // Happens every hour in a real app, and says nothing new.
    await client.auth.refreshSession();
    expect(heard).toEqual([{ userId: ana.id, email: ana.email }]);

    await api.auth.logOut();
    expect(heard).toEqual([{ userId: ana.id, email: ana.email }, null]);
    await expectError(api.profiles.me(), 'signed_out');

    stop();
    await api.auth.logIn({ email: ana.email, password: PASSWORD });
    expect(heard).toHaveLength(2);
  });

  it('logs out on this phone even without a connection, and leaves other phones alone', async () => {
    const ana = await join('ana');
    const tablet = await onAnotherPhone(ana);
    ana.phone.setOnline(false);
    await ana.api.auth.logOut();
    expect(await ana.api.auth.getSession()).toBeNull();
    expect((await tablet.api.profiles.me()).name).toBe('ana');
  });
});

describe('a forgotten password', () => {
  it('is replaced with a code from an email, which logs other phones out', async () => {
    const ana = await signUp('ana');
    const other = await onAnotherPhone(ana);
    const { api } = openApp();
    const heard: (Session | null)[] = [];
    api.auth.onChange((session) => heard.push(session));

    await api.auth.requestPasswordReset(ana.email);
    const code = /\b\d{6}\b/.exec(await emailTo(ana.email))![0];
    const wrong = code === '111111' ? '222222' : '111111';
    const input = { email: ana.email, password: 'a-new-password' };
    await expectError(api.auth.resetPassword({ ...input, code: wrong }), 'wrong_code');

    // The code only works once, but a password that is refused does not use it up.
    await expectError(
      api.auth.resetPassword({ ...input, code, password: 'short' }),
      'weak_password',
    );
    expect(heard).toEqual([]);
    await api.auth.resetPassword({ ...input, code });
    expect(heard).toEqual([{ userId: ana.id, email: ana.email }]);
    expect(await api.profiles.me()).toMatchObject({ id: ana.id });

    await expectError(
      other.client.auth.refreshSession().then(({ error }) => {
        if (error) throw new ApiError('signed_out');
      }),
      'signed_out',
    );
    const third = openApp().api.auth;
    await expectError(third.logIn({ email: ana.email, password: PASSWORD }), 'wrong_password');
    await third.logIn(input);
    await expectError(openApp().api.auth.resetPassword({ ...input, code }), 'wrong_code');
  });

  it('says nothing about who has an account', async () => {
    const { api } = openApp();
    const email = `${randomUUID()}@example.com`;
    await api.auth.requestPasswordReset(email);
    await expectError(
      api.auth.resetPassword({ email, code: '123456', password: 'a-new-password' }),
      'wrong_code',
    );
  });
});

describe('logging in with Google', () => {
  it('asks Google for an account and turns what comes back into a session', async () => {
    const ana = await signUp('ana');
    const { api, client, phone } = openApp();
    // Google cannot be part of a test. A link from an email comes back to the app the same way.
    phone.openLogInPage.mockImplementationOnce(async () => {
      await client.auth.signInWithOtp({
        email: ana.email,
        options: { emailRedirectTo: phone.returnUrl },
      });
      const link = /href="([^"]*verify[^"]*)"/.exec(await emailTo(ana.email))![1]!;
      const answer = await fetch(link.replaceAll('&amp;', '&'), { redirect: 'manual' });
      return answer.headers.get('location');
    });
    expect(await api.auth.logInWithGoogle()).toBe('signed_in');
    expect(await api.profiles.me()).toMatchObject({ id: ana.id });

    const asked = new URL(phone.openLogInPage.mock.calls[0]![0]);
    expect(asked.pathname).toBe('/auth/v1/authorize');
    expect(Object.fromEntries(asked.searchParams)).toMatchObject({
      provider: 'google',
      redirect_to: phone.returnUrl,
      prompt: 'select_account',
      code_challenge_method: 's256',
    });
  });

  it('is no error when someone changes their mind, and is one when something is wrong', async () => {
    const { api, phone } = openApp();
    expect(await api.auth.logInWithGoogle()).toBe('cancelled');
    const comeBackWith = (query: string) =>
      phone.openLogInPage.mockResolvedValueOnce(`${phone.returnUrl}?${query}`);
    comeBackWith('error=access_denied');
    expect(await api.auth.logInWithGoogle()).toBe('cancelled');
    comeBackWith('error=server_error&error_code=unexpected_failure');
    await expectError(api.auth.logInWithGoogle(), 'unknown');
    expect(await api.auth.getSession()).toBeNull();
    phone.setOnline(false);
    await expectError(api.auth.logInWithGoogle(), 'offline');
  });

  it('asks for the age in the first step, which cannot be skipped', async () => {
    const ana = await signUp('ana');
    // The same row Auth writes for someone new who comes from Google.
    await sql('delete from auth.users where id = $1', [ana.id]);
    await sql(
      `insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
       values ($1, $2, '{"provider": "google"}', '{"full_name": "Ana"}')`,
      [ana.id, ana.email],
    );
    const { profiles } = ana.api;
    expect(await profiles.me()).toMatchObject({ onboardingStep: 'about', hasConfirmedAge: false });
    const about = { name: 'Ana', bio: 'Hi', city: 'Porto' };
    await expectError(profiles.completeStep('about', about), 'invalid');
    const skip = await ana.client.rpc('complete_onboarding_step', {
      p_step: 'about',
      p_changes: { ...about, isAdult: false },
    });
    expect(skip.error).not.toBeNull();
    expect(await profiles.me()).toMatchObject({ onboardingStep: 'about', name: '' });

    const done = await profiles.completeStep('about', { ...about, isAdult: true });
    expect(done).toMatchObject({ onboardingStep: 'skills', hasConfirmedAge: true });
  });

  it('is not a way around the age for someone who signs up with an email', async () => {
    const { client } = openApp();
    const email = `${randomUUID()}@example.com`;
    const answer = await client.auth.signUp({
      email,
      password: PASSWORD,
      options: { data: { provider: 'google' } },
    });
    expect(answer.error).not.toBeNull();
  });
});

describe('a session that has to be renewed', () => {
  /** Closes the app, waits until the token has run out, and opens the app again. */
  function reopenLater(person: Person, { isOnline }: { isOnline: boolean }) {
    const saved = JSON.parse(person.phone.storage.getItem(SESSION_KEY)!) as object;
    const old = { ...saved, expires_at: Math.floor(Date.now() / 1000) - 60 };
    person.phone.storage.setItem(SESSION_KEY, JSON.stringify(old));
    person.phone.setOnline(isOnline);
    return openApp(person.phone);
  }

  it('is renewed by itself', async () => {
    const ana = await join('ana');
    const { api } = reopenLater(ana, { isOnline: true });
    expect((await api.profiles.me()).name).toBe('ana');
  });

  it('still opens the app without a connection, and works again as soon as there is one', async () => {
    const ana = await join('ana');
    const { api, phone } = reopenLater(ana, { isOnline: false });
    const heard: (Session | null)[] = [];
    api.auth.onChange((session) => heard.push(session));

    const started = Date.now();
    expect(await api.auth.getSession()).toEqual({ userId: ana.id, email: ana.email });
    await expectError(api.profiles.me(), 'offline');
    await expectError(api.chats.list(), 'offline');
    expect(Date.now() - started).toBeLessThan(1_000);

    phone.setOnline(true);
    expect((await api.profiles.me()).name).toBe('ana');
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(heard).toEqual([]);
  });

  it('can be ended without a connection, and does not come back afterwards', async () => {
    const ana = await join('ana');
    const { api, phone } = reopenLater(ana, { isOnline: false });
    const heard: (Session | null)[] = [];
    api.auth.onChange((session) => heard.push(session));
    await api.auth.logOut();
    expect(heard).toEqual([null]);
    phone.setOnline(true);
    await expectError(api.profiles.me(), 'signed_out');
    expect(await api.auth.getSession()).toBeNull();
    expect(heard.filter(Boolean)).toEqual([]);
  });

  it('ends for good when it was ended everywhere', async () => {
    const ana = await join('ana');
    await sql('delete from auth.sessions where user_id = $1', [ana.id]);
    const { api } = reopenLater(ana, { isOnline: true });
    const heard: (Session | null)[] = [];
    api.auth.onChange((session) => heard.push(session));
    await expectError(api.profiles.me(), 'signed_out');
    expect(heard).toEqual([null]);
    expect(await api.auth.getSession()).toBeNull();
  });

  it('is replaced when the server no longer accepts it, although the phone thinks it is fine', async () => {
    const ana = await join('ana');
    const saved = JSON.parse(ana.phone.storage.getItem(SESSION_KEY)!) as { access_token: string };
    const [header, claims] = saved.access_token.split('.');
    const broken = { ...saved, access_token: `${header}.${claims}.${'A'.repeat(86)}` };
    ana.phone.storage.setItem(SESSION_KEY, JSON.stringify(broken));
    expect((await ana.api.profiles.me()).name).toBe('ana');
  });
});

describe('onboarding', () => {
  it('continues on any phone at the step you left', async () => {
    const ana = await signUp('ana');
    await ana.api.profiles.completeStep('about', { name: 'Ana', bio: 'Hi', city: 'Porto' });
    const tablet = await onAnotherPhone(ana);
    expect(await tablet.api.profiles.me()).toMatchObject({ name: 'Ana', onboardingStep: 'skills' });
    const finished = await (async () => {
      await tablet.api.profiles.completeStep('skills', { skills: ['cad'] });
      await tablet.api.profiles.completeStep('interests', { interests: ['art'], hoursPerWeek: 9 });
      return tablet.api.profiles.completeStep('intent', { intent: 'both' });
    })();
    expect(finished).toMatchObject({ onboardingStep: null, hoursPerWeek: 9, intent: 'both' });
    expect(await ana.api.profiles.me()).toEqual(finished);
  });

  it('keeps your progress when you go back and change an earlier step', async () => {
    const ana = await signUp('ana');
    await ana.api.profiles.completeStep('about', { name: 'Ana', bio: 'Hi', city: 'Porto' });
    await ana.api.profiles.completeStep('skills', { skills: ['cad'] });
    const me = await ana.api.profiles.completeStep('about', { name: 'Ana C' });
    expect(me).toMatchObject({ name: 'Ana C', bio: 'Hi', onboardingStep: 'interests' });
  });

  it('does not finish with an empty profile, and saves nothing of that step', async () => {
    const ana = await signUp('ana');
    for (const step of ['about', 'skills', 'interests'] as const) {
      await ana.api.profiles.completeStep(step, {});
    }
    await expectError(ana.api.profiles.completeStep('intent', { intent: 'both' }), 'invalid');
    expect(await ana.api.profiles.me()).toMatchObject({
      intent: 'looking',
      onboardingStep: 'intent',
    });
  });

  it('cannot be skipped by calling the server yourself', async () => {
    const ana = await signUp('ana');
    const changes = { onboardingStep: null, onboarding_step: null, id: randomUUID(), name: 'Ana' };
    expect((await ana.client.rpc('update_profile', { p_changes: changes })).error).toBeNull();
    expect(await ana.api.profiles.me()).toMatchObject({
      id: ana.id,
      name: 'Ana',
      onboardingStep: 'about',
      hasConfirmedAge: true,
    });
  });

  it('hides people until they are done, and gives them nothing to do yet', async () => {
    const [ana, half] = await Promise.all([join('ana'), signUp('half')]);
    await expectError(ana.api.profiles.get(half.id), 'not_found');
    await expectError(half.api.deck.cards({ mode: 'looking' }), 'not_allowed');
    await expectError(half.api.projects.create(arm), 'not_allowed');
    await expectError(like(half, ana.id), 'not_allowed');
  });
});

describe('a profile', () => {
  it('saves every field, and leaves out ones that are not mentioned alone', async () => {
    const ana = await join('ana');
    const changes = {
      name: 'Ana Côrte-Real 🛠️',
      bio: 'I solder.',
      school: 'Universidade do Porto',
      city: 'Lisboa',
      skills: ['soldering', 'cad'] as ['soldering', 'cad'],
      interests: ['space', 'art'] as ['space', 'art'],
      hoursPerWeek: 60,
      githubUrl: 'https://github.com/ana',
      portfolioUrls: ['https://ana.example.com/work', 'https://example.org'],
      intent: 'both' as const,
    };
    const saved = await ana.api.profiles.update(changes);
    expect(saved).toEqual({
      id: ana.id,
      photoUrl: null,
      onboardingStep: null,
      hasConfirmedAge: true,
      ...changes,
    });
    expect(await ana.api.profiles.update({ hoursPerWeek: 1 })).toEqual({
      ...saved,
      hoursPerWeek: 1,
    });
    expect(await ana.api.profiles.update({ school: null, githubUrl: null })).toMatchObject({
      school: null,
      githubUrl: null,
      city: 'Lisboa',
    });
  });

  it('shows others everything but how far you are with onboarding', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const {
      onboardingStep: _step,
      hasConfirmedAge: _age,
      ...profile
    } = await ana.api.profiles.me();
    expect(await ben.api.profiles.get(ana.id)).toEqual(profile);
    expect(await ana.api.profiles.get(ana.id)).toEqual(profile);
    await expectError(ben.api.profiles.get(randomUUID()), 'not_found');
    await expectError(ben.api.profiles.get('not-an-id'), 'not_found');
  });

  const tooLong = (limit: number) => 'x'.repeat(limit + 1);
  const link = (length: number) => `https://example.com/${'x'.repeat(length)}`;

  it.each([
    ['an empty name', { name: '' }],
    ['no name', { name: null }],
    ['a blank name', { name: '   ' }],
    ['a name with a line break', { name: 'Ana\nBen' }],
    ['a long name', { name: tooLong(LIMITS.name) }],
    ['a long bio', { bio: tooLong(LIMITS.bio) }],
    ['a long city', { city: tooLong(LIMITS.city) }],
    ['a long school', { school: tooLong(LIMITS.school) }],
    ['an empty school', { school: '' }],
    ['no skills', { skills: [] }],
    ['an unknown skill', { skills: ['cad', 'mind-reading'] }],
    ['the same skill twice', { skills: ['cad', 'cad'] }],
    ['a skill that is an interest', { skills: ['climate'] }],
    [
      'too many interests',
      {
        interests: [
          'art',
          'books',
          'climate',
          'cycling',
          'drones',
          'education',
          'fashion',
          'film',
          'food',
        ],
      },
    ],
    ['skills that are not a list', { skills: 'cad' }],
    ['no hours', { hoursPerWeek: LIMITS.minHours - 1 }],
    ['too many hours', { hoursPerWeek: LIMITS.maxHours + 1 }],
    ['half an hour', { hoursPerWeek: 0.5 }],
    ['an unknown intent', { intent: 'bored' }],
    ['another site as GitHub', { githubUrl: 'https://gitlab.com/ana' }],
    ['GitHub without https', { githubUrl: 'http://github.com/ana' }],
    ['a link without https', { portfolioUrls: ['http://example.com'] }],
    ['a script as a link', { portfolioUrls: ['javascript:alert(1)'] }],
    ['a script hidden behind https', { portfolioUrls: ['https:javascript:alert(1)'] }],
    ['a link with a password in it', { portfolioUrls: ['https://ana:secret@example.com'] }],
    ['a link to this computer', { portfolioUrls: ['https://localhost/admin'] }],
    ['a link with a space', { portfolioUrls: ['https://example.com/a b'] }],
    ['two links in one', { portfolioUrls: ['https://example.com\nhttps://example.org'] }],
    ['a long link', { portfolioUrls: [link(LIMITS.url)] }],
    ['an empty link', { portfolioUrls: [null] }],
    ['too many links', { portfolioUrls: [1, 2, 3, 4, 5].map(link) }],
  ])('is refused by the database itself with %s', async (_what, changes) => {
    const ana = await shared;
    const before = await ana.api.profiles.me();
    const { error } = await ana.client.rpc('update_profile', {
      p_changes: { bio: 'New', ...changes },
    });
    expect(error).not.toBeNull();
    expect(await ana.api.profiles.me()).toEqual(before);
  });

  const shared = join('ana', { school: 'ISEP' });

  it('accepts everything right at the limit', async () => {
    const ana = await shared;
    const changes = {
      name: 'x'.repeat(LIMITS.name),
      bio: 'x'.repeat(LIMITS.bio),
      city: 'x'.repeat(LIMITS.city),
      school: 'x'.repeat(LIMITS.school),
      githubUrl: `https://github.com/${'x'.repeat(39)}`,
      portfolioUrls: [1, 2, 3].map(link).concat(link(LIMITS.url - link(0).length)),
      hoursPerWeek: LIMITS.maxHours,
    };
    expect(await ana.api.profiles.update(changes)).toMatchObject(changes);
  });

  it('gives the app one clear error for all of that', async () => {
    const ana = await shared;
    await expectError(ana.api.profiles.update({ name: '' }), 'invalid');
    await expectError(ana.api.profiles.update({ portfolioUrls: ['ftp://example.com'] }), 'invalid');
  });
});

describe('deleting an account', () => {
  it('removes everything about the person, and tidies up for everyone else', async () => {
    // Ben owns nothing here. He is on Ana's team, in chats, and in people's swipes and blocks.
    const { ana, ben, project, match: made } = await matchedOnProject();
    const [cy, dee] = await Promise.all([join('cy'), join('dee')]);
    await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
    const withCy = await match(ben, cy);
    await ben.api.chats.send({ id: randomUUID(), chatId: withCy.chatId, body: 'Hi Cy' });
    await like(dee, ben.id);
    await dee.api.safety.report({ personId: ben.id, reason: 'spam', details: '' });
    await ben.api.safety.report({ personId: cy.id, reason: 'other', details: 'Keep this' });
    await ben.api.safety.block(dee.id);
    const own = await ben.api.projects.create({ ...arm, title: 'Bens own' });

    const heard: (Session | null)[] = [];
    ben.api.auth.onChange((session) => heard.push(session));
    await ben.api.auth.deleteAccount();
    expect(await ben.api.auth.getSession()).toBeNull();
    expect(heard).toEqual([null]);

    // No table anywhere still has their id, except the log Auth keeps for itself.
    const columns = await sql<{ place: string; column: string }>(
      `select attrelid::regclass::text as place, attname as column
       from pg_attribute
       join pg_class on pg_class.oid = attrelid
       where relkind = 'r' and attnum > 0 and not attisdropped and atttypid = 'uuid'::regtype
         and relnamespace in ('public'::regnamespace, 'auth'::regnamespace)
         and relname <> 'audit_log_entries'`,
    );
    expect(columns.length).toBeGreaterThan(30);
    for (const { place, column } of columns) {
      const left = await sql(`select 1 from ${place} where "${column}" = $1`, [ben.id]);
      expect([place, column, left]).toEqual([place, column, []]);
    }

    await expectError(
      openApp().api.auth.logIn({ email: ben.email, password: PASSWORD }),
      'wrong_password',
    );
    await expectError(ana.api.profiles.get(ben.id), 'not_found');
    await expectError(cy.api.projects.get(own.id), 'not_found');
    expect((await cy.api.chats.list()).map(({ id }) => id)).not.toContain(withCy.chatId);

    // His spot on the team is free again, and what he reported is still there without his name.
    const left = await ana.api.projects.get(project.id);
    expect(left.members).toHaveLength(1);
    expect(left.roles.find(({ skill }) => skill === 'cad')).toMatchObject({ filled: 0 });
    const reports = await sql('select reporter_id, details from reports where person_id = $1', [
      cy.id,
    ]);
    expect(reports).toEqual([{ reporter_id: null, details: 'Keep this' }]);
  });

  it('takes a project and its team chat with its owner', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
    expect(await ben.api.projects.mine()).toHaveLength(1);
    await ana.api.auth.deleteAccount();
    expect(await ben.api.projects.mine()).toEqual([]);
    expect(await ben.api.chats.list()).toEqual([]);
    await expectError(ben.api.projects.get(project.id), 'not_found');
  });

  it('logs out other phones the next time they ask for something', async () => {
    const ana = await join('ana');
    const tablet = await onAnotherPhone(ana);
    const heard: (Session | null)[] = [];
    tablet.api.auth.onChange((session) => heard.push(session));
    await ana.api.auth.deleteAccount();
    await expectError(tablet.api.profiles.me(), 'signed_out');
    expect(heard).toEqual([null]);
    expect(await tablet.api.auth.getSession()).toBeNull();
  });
});
