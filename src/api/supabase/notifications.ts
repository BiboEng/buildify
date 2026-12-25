import type { NotificationsApi } from '@/api/contract';
import type { NotificationPath, NotificationState } from '@/domain/types';

import type { Call } from './database';
import type { Platform } from './platform';
import type { Sessions } from './session';

const OFFERED_KEY = 'buildify-notifications-offered';

/** Anyone who learns the address of a phone can send to it, so only our own screens are opened. */
function toPath(url: unknown): NotificationPath | null {
  if (url === '/matches') return url;
  const isChat = typeof url === 'string' && /^\/chat\/[0-9a-f-]{36}$/.test(url);
  return isChat ? (url as NotificationPath) : null;
}

/** Tells the database which phone to send to, for as long as someone is logged in on it. */
export class Notifications implements NotificationsApi {
  readonly isAvailable: boolean;
  /** Whether the database knows about this phone and the person who is logged in now. */
  private isRegistered = false;
  /** Logging out and in again must not end with the phone stopping what it just started. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly platform: Platform,
    private readonly sessions: Sessions,
    private readonly call: Call,
  ) {
    const phone = platform.notifications;
    this.isAvailable = phone !== null;
    if (!phone) return;

    this.settle();
    sessions.onChange((session) => {
      this.isRegistered = false;
      if (session) this.settle();
      else this.inTurn(() => phone.stop()).catch(() => {});
    });
    phone.onNewAddress(() => {
      this.isRegistered = false;
      this.settle();
    });
    // They may have been turned on in the phone's settings, or there was no connection before.
    platform.onActiveChange((isActive) => {
      if (isActive) this.settle();
    });
    platform.connection.subscribe(() => {
      if (platform.connection.isOnline()) this.settle();
    });
  }

  private inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }

  private register(): Promise<void> {
    return this.inTurn(async () => {
      const phone = this.platform.notifications;
      if (this.isRegistered || !phone || (await phone.state()) !== 'on') return;
      const userId = await this.sessions.userId();
      await this.call('register_phone', { p_token: await phone.address() });
      // Not when someone else logged in meanwhile. Their own turn comes next.
      this.isRegistered = userId === (await this.sessions.userId());
    });
  }

  /** In the background. When it does not work now, it is tried again the next time. */
  private settle(): void {
    this.register().catch(() => {});
  }

  async state(): Promise<NotificationState> {
    return this.platform.notifications?.state() ?? 'off';
  }

  async turnOn(): Promise<NotificationState> {
    const state = (await this.platform.notifications?.ask()) ?? 'off';
    if (state === 'on') await this.register();
    return state;
  }

  takeOffer(): boolean {
    const isFirst = this.platform.storage.getItem(OFFERED_KEY) === null;
    if (isFirst) this.platform.storage.setItem(OFFERED_KEY, 'yes');
    return isFirst;
  }

  onOpen(listener: (path: NotificationPath) => void) {
    return (
      this.platform.notifications?.onTap((url) => {
        const path = toPath(url);
        if (path) listener(path);
      }) ?? (() => {})
    );
  }
}
