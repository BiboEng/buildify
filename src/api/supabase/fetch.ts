import type { ConnectionApi } from '@/api/contract';

const REQUEST_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;

function untilOnline(connection: ConnectionApi): Promise<void> {
  if (connection.isOnline()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = connection.subscribe(() => {
      if (!connection.isOnline()) return;
      stop();
      resolve();
    });
  });
}

/** The `fetch` for the Supabase client, with better manners on a bad connection. */
export function createFetch(
  connection: ConnectionApi,
  send: typeof fetch = (...request) => fetch(...request),
): typeof fetch {
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);

    // Renewing a session waits for the connection to come back. If it failed instead, Auth would
    // not try again for a whole minute, and the app would look offline long after it no longer is.
    if (url.includes('grant_type=refresh_token')) await untilOnline(connection);

    // Give up on a server that never answers, so a screen ends up at "try again" and not at an
    // endless spinner.
    const isUpload = url.includes('/storage/v1/') && init?.method === 'POST';
    const controller = new AbortController();
    const stop = () => controller.abort();
    const timer = setTimeout(stop, isUpload ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
    init?.signal?.addEventListener('abort', stop);
    try {
      return await send(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      init?.signal?.removeEventListener('abort', stop);
    }
  };
}
