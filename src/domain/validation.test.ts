import type { ProjectInput } from './types';
import {
  checkMessage,
  checkProfile,
  checkProject,
  checkSignUp,
  LIMITS,
  linkLabel,
  parseGithubUrl,
  parseHttpsUrl,
  tidyParagraphs,
} from './validation';

describe('parseHttpsUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    ['example.com/work', 'https://example.com/work'],
    ['  https://example.com/  ', 'https://example.com'],
    ['https://sub.example.co.uk/a?b=c#d', 'https://sub.example.co.uk/a?b=c#d'],
    ['HTTPS://Example.com', 'https://example.com'],
  ])('accepts %s', (input, url) => {
    expect(parseHttpsUrl(input)).toEqual({ ok: true, url });
  });

  it.each([
    'http://example.com',
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://example.com',
    'mailto:me@example.com',
    'file:///etc/passwd',
  ])('refuses %s because it is not https', (input) => {
    expect(parseHttpsUrl(input)).toEqual({ ok: false, error: 'Links have to start with https://' });
  });

  it.each([
    'not a link',
    'localhost',
    'https://',
    'https://localhost',
    'https://127.0.0.1',
    'hello',
  ])('refuses %s because it is not a full link', (input) => {
    expect(parseHttpsUrl(input).ok).toBe(false);
  });

  it('refuses links that hide a login', () => {
    expect(parseHttpsUrl('https://github.com@evil.example').ok).toBe(false);
  });

  it('refuses very long links', () => {
    expect(parseHttpsUrl(`https://example.com/${'a'.repeat(LIMITS.url)}`).ok).toBe(false);
  });
});

describe('parseGithubUrl', () => {
  it.each(['octocat', '@octocat', 'github.com/octocat', 'https://www.github.com/octocat/'])(
    'turns %s into a profile link',
    (input) => {
      expect(parseGithubUrl(input)).toEqual({ ok: true, url: 'https://github.com/octocat' });
    },
  );

  it.each(['https://gitlab.com/octocat', 'https://github.com', 'https://github.com/octocat/repo'])(
    'refuses %s',
    (input) => {
      expect(parseGithubUrl(input).ok).toBe(false);
    },
  );
});

describe('linkLabel', () => {
  it('names the site, or the repo on GitHub', () => {
    expect(linkLabel('https://www.example.com/work')).toBe('example.com');
    expect(linkLabel('https://github.com/octocat/rover-arm')).toBe('rover-arm');
    expect(linkLabel('https://github.com/octocat')).toBe('octocat');
  });
});

describe('checkSignUp', () => {
  const valid = { email: ' Ana@Example.com ', password: 'long enough', isAdult: true };

  it('accepts a full form and tidies the email', () => {
    expect(checkSignUp(valid)).toEqual({
      ok: true,
      value: { email: 'ana@example.com', password: 'long enough', isAdult: true },
    });
  });

  it('asks people to confirm they are 18 or older', () => {
    const result = checkSignUp({ ...valid, isAdult: false });
    expect(result.ok ? {} : result.errors.isAdult).toBe(
      'You need to be 18 or older to use Buildify.',
    );
  });

  it.each(['', 'ana', 'ana@', 'ana@example', 'a na@example.com'])(
    'refuses the email "%s"',
    (email) => {
      expect(checkSignUp({ ...valid, email }).ok).toBe(false);
    },
  );

  it('refuses passwords that are too short or too long', () => {
    expect(checkSignUp({ ...valid, password: 'short' }).ok).toBe(false);
    expect(checkSignUp({ ...valid, password: 'a'.repeat(73) }).ok).toBe(false);
  });
});

describe('checkProfile', () => {
  it('only checks the fields it is given', () => {
    expect(checkProfile({ name: '  Ana   Costa ' })).toEqual({
      ok: true,
      value: { name: 'Ana Costa' },
    });
  });

  it('says what is wrong with each field', () => {
    const result = checkProfile({
      name: ' ',
      bio: 'x'.repeat(LIMITS.bio + 1),
      city: '',
      skills: [],
      hoursPerWeek: 0,
      portfolioUrls: ['http://example.com'],
    });
    expect(result.ok ? {} : result.errors).toEqual({
      name: 'Enter your name.',
      bio: 'Use 160 characters or fewer. This has 161.',
      city: 'Enter the city you live in.',
      skills: 'Pick at least one skill.',
      hoursPerWeek: 'Enter between 1 and 60 hours.',
      portfolioUrls: 'http://example.com: Links have to start with https://',
    });
  });

  it('treats an empty school and GitHub link as not set', () => {
    expect(checkProfile({ school: '  ', githubUrl: '' })).toEqual({
      ok: true,
      value: { school: null, githubUrl: null },
    });
  });

  it('drops empty and repeated portfolio links', () => {
    expect(checkProfile({ portfolioUrls: ['example.com', '', 'https://example.com/'] })).toEqual({
      ok: true,
      value: { portfolioUrls: ['https://example.com'] },
    });
  });
});

describe('checkProject', () => {
  const valid: ProjectInput = {
    title: 'Rover arm',
    pitch: 'An arm for our rover.',
    description: '',
    stage: 'idea',
    isRemote: false,
    city: 'Montreal',
    school: null,
    links: [],
    roles: [{ skill: 'cad', spots: 1 }],
  };
  const errorsFor = (changes: Partial<ProjectInput>) => {
    const result = checkProject({ ...valid, ...changes });
    return result.ok ? {} : result.errors;
  };

  it('accepts a valid project', () => {
    expect(checkProject(valid).ok).toBe(true);
  });

  it('needs a city unless the project is remote', () => {
    expect(errorsFor({ city: ' ' })).toHaveProperty('city');
    expect(checkProject({ ...valid, city: 'Berlin', isRemote: true })).toMatchObject({
      ok: true,
      value: { city: null, isRemote: true },
    });
  });

  it('needs at least one role, listed once, with a sensible number of spots', () => {
    expect(errorsFor({ roles: [] }).roles).toBe('Add at least one role you need.');
    expect(errorsFor({ roles: [{ skill: 'cad', spots: 0 }] })).toHaveProperty('roles');
    expect(errorsFor({ roles: [{ skill: 'cad', spots: 10 }] })).toHaveProperty('roles');
    expect(
      errorsFor({
        roles: [
          { skill: 'cad', spots: 1 },
          { skill: 'cad', spots: 2 },
        ],
      }),
    ).toHaveProperty('roles');
  });

  it('refuses links that are not https', () => {
    expect(errorsFor({ links: ['http://example.com'] })).toHaveProperty('links');
  });
});

describe('messages', () => {
  it('keeps line breaks but not walls of empty space', () => {
    expect(tidyParagraphs('  hello \r\n\r\n\r\n\r\n  there  ')).toBe('hello\n\nthere');
  });

  it('refuses empty and very long messages', () => {
    expect(checkMessage('  \n ').ok).toBe(false);
    expect(checkMessage('a'.repeat(LIMITS.message + 1)).ok).toBe(false);
    expect(checkMessage(' hi ')).toEqual({ ok: true, value: 'hi' });
  });
});
