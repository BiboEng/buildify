import { isInterestId, isSkillId } from './skills';
import type { Intent, ProfileChanges, ProjectInput, RoleInput } from './types';

/** The database enforces the same limits, so the app can never save something it would refuse. */
export const LIMITS = {
  name: 50,
  bio: 160,
  city: 60,
  school: 80,
  title: 60,
  pitch: 120,
  description: 2000,
  url: 200,
  portfolioUrls: 4,
  projectLinks: 5,
  skills: 10,
  interests: 8,
  roles: 6,
  spotsPerRole: 9,
  minHours: 1,
  maxHours: 60,
  minPassword: 8,
  /** Longer passwords are cut off by the hashing the server uses. */
  maxPassword: 72,
  message: 2000,
  reportDetails: 1000,
} as const;

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

export type Checked<Value, Field extends string> =
  { ok: true; value: Value } | { ok: false; errors: FieldErrors<Field> };

function finish<Value, Field extends string>(
  value: Value,
  errors: FieldErrors<Field>,
): Checked<Value, Field> {
  return Object.values(errors).some(Boolean) ? { ok: false, errors } : { ok: true, value };
}

/** Trims the ends and turns runs of spaces and line breaks into one space. */
export function tidyLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Trims the ends, keeps line breaks, and allows at most one empty line in a row. */
export function tidyParagraphs(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function tooLong(value: string, limit: number): string | undefined {
  return value.length > limit
    ? `Use ${limit} characters or fewer. This has ${value.length}.`
    : undefined;
}

// Links ----------------------------------------------------------------------

type ParsedUrl = { ok: true; url: string } | { ok: false; error: string };

const HTTPS_ONLY = 'Links have to start with https://';
const NOT_A_LINK = 'This is not a full link. Try something like https://example.com';

/** Accepts `example.com` or `https://example.com`. Refuses every other kind of link. */
export function parseHttpsUrl(input: string): ParsedUrl {
  const value = input.trim();
  if (/\s/.test(value)) return { ok: false, error: NOT_A_LINK };

  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase();
  const looksLikeHostAndPort = /^[a-z0-9.-]+\.[a-z]{2,}:\d+/i.test(value);
  if (scheme && scheme !== 'https' && !looksLikeHostAndPort) {
    return { ok: false, error: HTTPS_ONLY };
  }

  let url: URL;
  try {
    url = new URL(scheme === 'https' ? value : `https://${value}`);
  } catch {
    return { ok: false, error: NOT_A_LINK };
  }

  const hostIsReal = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/i;
  if (url.protocol !== 'https:' || !hostIsReal.test(url.hostname)) {
    return { ok: false, error: NOT_A_LINK };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'Remove the username and password from this link.' };
  }

  const clean = url.toString().replace(/\/$/, '');
  const error = tooLong(clean, LIMITS.url);
  return error ? { ok: false, error } : { ok: true, url: clean };
}

/** Accepts `username`, `github.com/username` or the full link to a GitHub profile. */
export function parseGithubUrl(input: string): ParsedUrl {
  const value = input.trim().replace(/^@/, '');
  const username = /^[a-z0-9](?:[a-z0-9-]{0,38})$/i;
  if (username.test(value)) return { ok: true, url: `https://github.com/${value}` };

  const parsed = parseHttpsUrl(value);
  if (!parsed.ok) return parsed;

  const url = new URL(parsed.url);
  const [name, ...rest] = url.pathname.split('/').filter(Boolean);
  const isGithub = url.hostname === 'github.com' || url.hostname === 'www.github.com';
  if (!isGithub || !name || !username.test(name) || rest.length > 0) {
    return {
      ok: false,
      error: 'Enter a GitHub username or a link like https://github.com/username',
    };
  }
  return { ok: true, url: `https://github.com/${name}` };
}

/** What a link sticker says: the site, without the parts nobody reads. */
export function linkLabel(url: string): string {
  try {
    const { hostname, pathname } = new URL(url);
    const host = hostname.replace(/^www\./, '');
    if (host !== 'github.com') return host;
    const [owner, repo] = pathname.split('/').filter(Boolean);
    return repo ?? owner ?? 'GitHub';
  } catch {
    return url;
  }
}

function checkLinks(
  links: string[],
  limit: number,
): { links: string[]; error: string | undefined } {
  const filled = links.map((link) => link.trim()).filter(Boolean);
  if (filled.length > limit) return { links: filled, error: `Add up to ${limit} links.` };

  const clean: string[] = [];
  for (const link of filled) {
    const parsed = parseHttpsUrl(link);
    if (!parsed.ok) return { links: filled, error: `${link}: ${parsed.error}` };
    if (!clean.includes(parsed.url)) clean.push(parsed.url);
  }
  return { links: clean, error: undefined };
}

// Account --------------------------------------------------------------------

export interface Credentials {
  email: string;
  password: string;
}

const ADULTS_ONLY = 'You need to be 18 or older to use Buildify.';

export function checkEmail(input: string): string | undefined {
  const email = input.trim();
  if (!email) return 'Enter your email address.';
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) {
    return 'This email address looks incomplete. Check it for typos.';
  }
  return undefined;
}

export function checkLogIn(input: Credentials): Checked<Credentials, 'email' | 'password'> {
  return finish(
    { email: input.email.trim().toLowerCase(), password: input.password },
    {
      email: checkEmail(input.email),
      password: input.password ? undefined : 'Enter your password.',
    },
  );
}

function checkNewPassword(password: string): string | undefined {
  if (password.length < LIMITS.minPassword) {
    return `Use at least ${LIMITS.minPassword} characters.`;
  }
  return password.length > LIMITS.maxPassword
    ? `Use ${LIMITS.maxPassword} characters or fewer.`
    : undefined;
}

export interface PasswordReset extends Credentials {
  /** From the email. */
  code: string;
}

/** The email was checked when the code was asked for. Codes are often pasted with spaces. */
export function checkPasswordReset(
  input: PasswordReset,
): Checked<PasswordReset, 'code' | 'password'> {
  const code = input.code.replace(/\s/g, '');
  return finish(
    { email: input.email.trim().toLowerCase(), code, password: input.password },
    {
      code: /^\d{6,10}$/.test(code) ? undefined : 'Enter the numbers from the email.',
      password: checkNewPassword(input.password),
    },
  );
}

export function checkSignUp(
  input: Credentials & { isAdult: boolean },
): Checked<Credentials & { isAdult: true }, 'email' | 'password' | 'isAdult'> {
  const { password } = input;
  return finish(
    { email: input.email.trim().toLowerCase(), password, isAdult: true as const },
    {
      email: checkEmail(input.email),
      password: checkNewPassword(password),
      isAdult: input.isAdult ? undefined : ADULTS_ONLY,
    },
  );
}

// Profile --------------------------------------------------------------------

export type ProfileField =
  | 'name'
  | 'bio'
  | 'school'
  | 'city'
  | 'skills'
  | 'interests'
  | 'hoursPerWeek'
  | 'githubUrl'
  | 'portfolioUrls'
  | 'intent'
  | 'isAdult';

const INTENTS: readonly Intent[] = ['has_project', 'looking', 'both'];

/** Checks only the fields that are present, so one step of a form can be checked on its own. */
export function checkProfile(input: ProfileChanges): Checked<ProfileChanges, ProfileField> {
  const value: ProfileChanges = { ...input };
  const errors: FieldErrors<ProfileField> = {};

  if (input.name !== undefined) {
    value.name = tidyLine(input.name);
    errors.name = value.name ? tooLong(value.name, LIMITS.name) : 'Enter your name.';
  }
  if (input.bio !== undefined) {
    value.bio = tidyLine(input.bio);
    errors.bio = value.bio
      ? tooLong(value.bio, LIMITS.bio)
      : 'Write a line about what you like to build.';
  }
  if (input.city !== undefined) {
    value.city = tidyLine(input.city);
    errors.city = value.city ? tooLong(value.city, LIMITS.city) : 'Enter the city you live in.';
  }
  if (input.school !== undefined) {
    value.school = tidyLine(input.school ?? '') || null;
    errors.school = tooLong(value.school ?? '', LIMITS.school);
  }
  if (input.skills !== undefined) {
    value.skills = [...new Set(input.skills)].filter(isSkillId);
    if (value.skills.length === 0) errors.skills = 'Pick at least one skill.';
    else if (value.skills.length > LIMITS.skills) {
      errors.skills = `Pick up to ${LIMITS.skills} skills.`;
    }
  }
  if (input.interests !== undefined) {
    value.interests = [...new Set(input.interests)].filter(isInterestId);
    if (value.interests.length === 0) errors.interests = 'Pick at least one interest.';
    else if (value.interests.length > LIMITS.interests) {
      errors.interests = `Pick up to ${LIMITS.interests} interests.`;
    }
  }
  if (input.hoursPerWeek !== undefined) {
    const hours = input.hoursPerWeek;
    if (!Number.isInteger(hours) || hours < LIMITS.minHours || hours > LIMITS.maxHours) {
      errors.hoursPerWeek = `Enter between ${LIMITS.minHours} and ${LIMITS.maxHours} hours.`;
    }
  }
  if (input.githubUrl !== undefined) {
    const link = input.githubUrl?.trim() ?? '';
    const parsed = link ? parseGithubUrl(link) : null;
    value.githubUrl = parsed?.ok ? parsed.url : null;
    if (parsed && !parsed.ok) errors.githubUrl = parsed.error;
  }
  if (input.portfolioUrls !== undefined) {
    const checked = checkLinks(input.portfolioUrls, LIMITS.portfolioUrls);
    value.portfolioUrls = checked.links;
    errors.portfolioUrls = checked.error;
  }
  if (input.intent !== undefined && !INTENTS.includes(input.intent)) {
    errors.intent = 'Choose at least one.';
  }
  if (input.isAdult !== undefined && !input.isAdult) errors.isAdult = ADULTS_ONLY;

  return finish(value, errors);
}

// Projects -------------------------------------------------------------------

export type ProjectField =
  'title' | 'pitch' | 'description' | 'city' | 'school' | 'links' | 'roles';

function checkRoles(roles: RoleInput[]): string | undefined {
  if (roles.length === 0) return 'Add at least one role you need.';
  if (roles.length > LIMITS.roles) return `Add up to ${LIMITS.roles} roles.`;
  if (new Set(roles.map((role) => role.skill)).size !== roles.length) {
    return 'Each skill can only be listed once. Change the number of spots instead.';
  }
  const spotsAreValid = roles.every(
    ({ skill, spots }) =>
      isSkillId(skill) && Number.isInteger(spots) && spots >= 1 && spots <= LIMITS.spotsPerRole,
  );
  return spotsAreValid ? undefined : `Each role can have 1 to ${LIMITS.spotsPerRole} spots.`;
}

export function checkProject(input: ProjectInput): Checked<ProjectInput, ProjectField> {
  const title = tidyLine(input.title);
  const pitch = tidyLine(input.pitch);
  const description = tidyParagraphs(input.description);
  const city = input.isRemote ? null : tidyLine(input.city ?? '') || null;
  const school = tidyLine(input.school ?? '') || null;
  const { links, error: linkError } = checkLinks(input.links, LIMITS.projectLinks);

  return finish(
    { ...input, title, pitch, description, city, school, links },
    {
      title: title ? tooLong(title, LIMITS.title) : 'Give your project a title.',
      pitch: pitch ? tooLong(pitch, LIMITS.pitch) : 'Say what you are building in one line.',
      description: tooLong(description, LIMITS.description),
      city:
        input.isRemote || city
          ? tooLong(city ?? '', LIMITS.city)
          : 'Enter a city, or mark the project as remote.',
      school: tooLong(school ?? '', LIMITS.school),
      links: linkError,
      roles: checkRoles(input.roles),
    },
  );
}

// Messages -------------------------------------------------------------------

export function checkMessage(body: string): Checked<string, 'body'> {
  const value = tidyParagraphs(body);
  return finish(value, {
    body: value ? tooLong(value, LIMITS.message) : 'Write a message first.',
  });
}
