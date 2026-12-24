import { ApiError } from '@/domain/errors';
import type { PickedImage } from '@/domain/types';

import { storageError } from './errors';
import type { Client, Platform } from './platform';

const BUCKET = 'images';
/** The bucket has the same limits. Checking here saves an upload that would be refused. */
const MAX_BYTES = 5 * 1024 * 1024;
/** Names are random and never used twice, so a picture can be kept for a year. */
const CACHE_SECONDS = String(365 * 24 * 60 * 60);
const FILES_PER_PAGE = 100;

/** Looks at the first bytes, because a file can have any name. */
function imageType(data: ArrayBuffer): { extension: string; contentType: string } | null {
  const text = String.fromCharCode(...new Uint8Array(data.slice(0, 12)));
  if (text.startsWith('\xff\xd8\xff')) return { extension: 'jpg', contentType: 'image/jpeg' };
  if (text.startsWith('\x89PNG')) return { extension: 'png', contentType: 'image/png' };
  if (text.startsWith('RIFF') && text.endsWith('WEBP')) {
    return { extension: 'webp', contentType: 'image/webp' };
  }
  return null;
}

/** Profile photos and project covers. Each person has one folder, named after their id. */
export class Images {
  constructor(
    private readonly client: Client,
    private readonly platform: Platform,
  ) {}

  private get bucket() {
    return this.client.storage.from(BUCKET);
  }

  /** Returns where the picture is in the bucket. */
  async upload(userId: string, { uri }: PickedImage): Promise<string> {
    const data = await this.platform.readFile(uri).catch((cause: unknown) => {
      throw new ApiError('image_rejected', { cause });
    });
    const type = imageType(data);
    if (!type || data.byteLength > MAX_BYTES) throw new ApiError('image_rejected');

    const path = `${userId}/${this.platform.newId()}.${type.extension}`;
    const { error } = await this.bucket.upload(path, data, {
      contentType: type.contentType,
      cacheControl: CACHE_SECONDS,
    });
    if (error) throw storageError(error);
    return path;
  }

  /** A picture nobody uses any more does no harm, so nothing waits for this or fails with it. */
  discard(path: string): void {
    this.bucket.remove([path]).catch(() => {});
  }

  async removeAll(userId: string): Promise<void> {
    for (;;) {
      const { data, error } = await this.bucket.list(userId, { limit: FILES_PER_PAGE });
      if (error) throw storageError(error);
      if (data.length === 0) return;
      const removed = await this.bucket.remove(data.map((file) => `${userId}/${file.name}`));
      if (removed.error) throw storageError(removed.error);
      // Stops here if the server says yes but deletes nothing, and does not go round forever.
      if (removed.data.length === 0) throw new ApiError('unknown');
    }
  }

  /**
   * The database answers with paths, because the address of a picture depends on which server the
   * app is talking to. This turns every path in an answer into an address.
   */
  withUrls(value: unknown, key?: string): unknown {
    if (Array.isArray(value)) return value.map((item) => this.withUrls(item));
    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(
        Object.entries(value).map(([name, item]) => [name, this.withUrls(item, name)]),
      );
    }
    const isPath = typeof value === 'string' && (key === 'photoUrl' || key === 'coverUrl');
    return isPath ? this.bucket.getPublicUrl(value).data.publicUrl : value;
  }
}
