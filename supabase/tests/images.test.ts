import { randomUUID } from 'node:crypto';

import type { PickedImage } from '@/domain/types';

import { settings, sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  expectError,
  join,
  matchedOnProject,
  openApp,
  roleFor,
  type Person,
} from './support/people';

afterAll(cleanUp);

const picture = (start: number[], size = 64): PickedImage => {
  const bytes = Buffer.alloc(size);
  Buffer.from(start).copy(bytes);
  return { uri: `data:application/octet-stream;base64,${bytes.toString('base64')}` };
};
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
const jpeg = () => picture(JPEG);

const bucket = (person: Pick<Person, 'client'>) => person.client.storage.from('images');
const pathOf = (url: string | null) => decodeURIComponent(url!.split('/images/')[1]!);

/** The files someone has, straight from the database. */
const filesOf = async (person: Person): Promise<string[]> => {
  const rows = await sql<{ name: string }>(
    `select name from storage.objects where bucket_id = 'images' and name like $1 order by name`,
    [`${person.id}/%`],
  );
  return rows.map(({ name }) => name);
};

/** Old pictures are deleted in the background, so this waits for the right ones to be left. */
async function expectFiles(person: Person, expected: (string | null)[]): Promise<void> {
  const paths = expected.map(pathOf).sort();
  for (let tries = 0; tries < 50; tries++) {
    if (JSON.stringify(await filesOf(person)) === JSON.stringify(paths)) return;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  expect(await filesOf(person)).toEqual(paths);
}

describe('a profile photo', () => {
  it.each([
    ['JPEG', JPEG, 'image/jpeg', 'jpg'],
    ['PNG', PNG, 'image/png', 'png'],
    ['WebP', WEBP, 'image/webp', 'webp'],
  ])(
    'can be a %s, and anyone who has its address can see it',
    async (_name, start, type, ending) => {
      const ana = await join('ana');
      const { photoUrl } = await ana.api.profiles.update({ photo: picture(start) });
      expect(photoUrl).toMatch(
        new RegExp(
          `^${settings.url}/storage/v1/object/public/images/${ana.id}/[0-9a-f-]{36}\\.${ending}$`,
        ),
      );
      const response = await fetch(photoUrl!);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe(type);
      expect(response.headers.get('cache-control')).toContain('max-age=31536000');
      expect((await response.arrayBuffer()).byteLength).toBe(64);

      const ben = await join('ben');
      expect((await ben.api.profiles.get(ana.id)).photoUrl).toBe(photoUrl);
    },
  );

  it('replaces the one before it, and taking it off deletes it', async () => {
    const ana = await join('ana');
    const first = await ana.api.profiles.update({ photo: jpeg() });
    const second = await ana.api.profiles.update({ photo: jpeg(), bio: 'New photo' });
    expect(second.photoUrl).not.toBe(first.photoUrl);
    expect(Object.keys(second)).not.toContain('replacedImage');
    await expectFiles(ana, [second.photoUrl]);

    expect((await ana.api.profiles.update({ bio: 'Same photo' })).photoUrl).toBe(second.photoUrl);
    await expectFiles(ana, [second.photoUrl]);

    expect((await ana.api.profiles.update({ photo: null })).photoUrl).toBeNull();
    await expectFiles(ana, []);
  });

  it('can be added while signing up', async () => {
    const ana = await join('ana', { photo: jpeg() });
    expect((await ana.api.profiles.me()).photoUrl).toContain(ana.id);
  });

  it('is refused when it is too big, not a picture, or cannot be read', async () => {
    const ana = await join('ana');
    const refused = [
      picture(JPEG, 5 * 1024 * 1024 + 1),
      picture([0x3c, 0x73, 0x76, 0x67]),
      { uri: 'data:text/plain,hello' },
      { uri: 'nowhere://photo.jpg' },
    ];
    for (const photo of refused) {
      await expectError(ana.api.profiles.update({ photo }), 'image_rejected');
    }
    await expectFiles(ana, []);
  });
});

describe('a project cover', () => {
  it('is kept, replaced or taken off with the rest of the form', async () => {
    const ana = await join('ana');
    const project = await ana.api.projects.create({ ...arm, cover: jpeg() });
    expect(project.coverUrl).toContain(`/images/${ana.id}/`);

    const kept = await ana.api.projects.update(project.id, { ...arm, title: 'Arm 2' });
    expect(kept).toMatchObject({ title: 'Arm 2', coverUrl: project.coverUrl });
    const replaced = await ana.api.projects.update(project.id, { ...arm, cover: picture(PNG) });
    await expectFiles(ana, [replaced.coverUrl]);
    const without = await ana.api.projects.update(project.id, { ...arm, cover: null });
    expect(without.coverUrl).toBeNull();
    await expectFiles(ana, []);
  });

  it('is not left behind when the project is refused', async () => {
    const { ana, ben, project, match } = await matchedOnProject();
    await addToTeam(ana, ben, match.id, roleFor(project, 'cad'));
    const other = { ...arm, cover: jpeg(), roles: [{ skill: 'music' as const, spots: 1 }] };
    await expectError(ana.api.projects.update(project.id, other), 'role_in_use');
    await expectFiles(ana, []);
  });
});

describe('deleting an account', () => {
  it('deletes every picture, also when there are more than fit on one page', async () => {
    const ana = await join('ana');
    const { photoUrl } = await ana.api.profiles.update({ photo: jpeg() });
    const extra = Array.from({ length: 120 }, () => `${ana.id}/${randomUUID()}.jpg`);
    await Promise.all(
      extra.map((path) =>
        bucket(ana).upload(path, Buffer.from(JPEG), { contentType: 'image/jpeg' }),
      ),
    );
    expect(await filesOf(ana)).toHaveLength(121);
    await ana.api.auth.deleteAccount();
    expect(await filesOf(ana)).toEqual([]);
    expect((await fetch(photoUrl!)).status).toBeGreaterThanOrEqual(400);
  });
});

describe('the bucket itself', () => {
  const type = { contentType: 'image/jpeg' };
  const file = Buffer.from(JPEG);

  it('refuses other files and big ones, whatever the app checked', async () => {
    const ana = await join('ana');
    const name = () => `${ana.id}/${randomUUID()}.jpg`;
    const html = await bucket(ana).upload(name(), file, { contentType: 'text/html' });
    expect(html.error).not.toBeNull();
    const svg = await bucket(ana).upload(name(), file, { contentType: 'image/svg+xml' });
    expect(svg.error).not.toBeNull();
    const big = await bucket(ana).upload(name(), Buffer.alloc(5 * 1024 * 1024 + 1), type);
    expect(big.error).not.toBeNull();
    expect(await filesOf(ana)).toEqual([]);
  });

  it('only takes random names in your own folder', async () => {
    const [ana, mallory] = await Promise.all([join('ana'), join('mallory')]);
    const id = randomUUID();
    const refused = [
      `${ana.id}/${id}.jpg`,
      `${ana.id}/../${ana.id}/${id}.jpg`,
      `${id}.jpg`,
      `${mallory.id}/me.jpg`,
      `${mallory.id}/${id}.html`,
      `${mallory.id}/${id}.jpg.html`,
      `${mallory.id}/deeper/${id}.jpg`,
      `${mallory.id.toUpperCase()}/${id}.jpg`,
    ];
    for (const path of refused) {
      const { error } = await bucket(mallory).upload(path, file, type);
      expect([path, error === null]).toEqual([path, false]);
      const signed = await bucket(mallory).createSignedUploadUrl(path);
      expect([path, signed.data]).toEqual([path, null]);
    }
    expect(await filesOf(ana)).toEqual([]);
    expect(await filesOf(mallory)).toEqual([]);
  });

  it("keeps everyone out of other people's folders", async () => {
    const [ana, mallory] = await Promise.all([join('ana'), join('mallory')]);
    const { photoUrl } = await ana.api.profiles.update({ photo: jpeg() });
    const path = pathOf(photoUrl);
    const mine = `${mallory.id}/${randomUUID()}.jpg`;
    await bucket(mallory).upload(mine, file, type);

    for (const visitor of [mallory, openApp()]) {
      expect((await bucket(visitor).list(ana.id)).data ?? []).toEqual([]);
      expect((await bucket(visitor).list('', { search: ana.id })).data ?? []).toEqual([]);
      expect((await bucket(visitor).remove([path])).data ?? []).toEqual([]);
      expect((await bucket(visitor).update(path, file, type)).error).not.toBeNull();
      expect(
        (await bucket(visitor).upload(path, file, { ...type, upsert: true })).error,
      ).not.toBeNull();
      expect((await bucket(visitor).move(path, mine)).error).not.toBeNull();
      expect(
        (await bucket(visitor).copy(path, `${mallory.id}/${randomUUID()}.jpg`)).error,
      ).not.toBeNull();
      expect((await bucket(visitor).move(mine, path)).error).not.toBeNull();
      expect(
        (await bucket(visitor).copy(mine, `${ana.id}/${randomUUID()}.jpg`)).error,
      ).not.toBeNull();
    }
    expect((await bucket(mallory).list('')).data?.map(({ name }) => name)).toEqual([mallory.id]);
    expect(await filesOf(ana)).toEqual([path]);
    expect(await filesOf(mallory)).toEqual([mine]);
    expect((await fetch(photoUrl!)).status).toBe(200);
  });

  it('lets a visitor add nothing', async () => {
    const visitor = openApp();
    const { error } = await bucket(visitor).upload(
      `${randomUUID()}/${randomUUID()}.jpg`,
      file,
      type,
    );
    expect(error).not.toBeNull();
    expect((await visitor.client.storage.listBuckets()).data ?? []).toEqual([]);
  });

  it("refuses someone else's picture, or one that does not exist, as your own", async () => {
    const [ana, mallory] = await Promise.all([join('ana'), join('mallory')]);
    const path = pathOf((await ana.api.profiles.update({ photo: jpeg() })).photoUrl);
    const { cover: _cover, ...form } = { ...arm, roles: [{ skill: 'cad', spots: 1 }] };
    for (const photoPath of [
      path,
      `${mallory.id}/${randomUUID()}.jpg`,
      'https://example.com/a.jpg',
      '',
    ]) {
      const changed = await mallory.client.rpc('update_profile', { p_changes: { photoPath } });
      expect([photoPath, changed.error?.message]).toEqual([photoPath, 'image_rejected']);
      const created = await mallory.client.rpc('create_project', {
        p_input: { ...form, coverPath: photoPath },
      });
      expect([photoPath, created.error?.message]).toEqual([photoPath, 'image_rejected']);
    }
    expect((await mallory.api.profiles.me()).photoUrl).toBeNull();
    expect(await mallory.api.projects.mine()).toEqual([]);
  });
});
