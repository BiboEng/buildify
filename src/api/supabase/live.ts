import type { RealtimeChannel } from '@supabase/supabase-js';

import type { LiveApi, LiveEvent } from '@/api/contract';

import type { Client, Platform } from './platform';
import type { Sessions } from './session';

/** How long to wait before opening the channel again after the server closed it. */
const REOPEN_AFTER_MS = 3_000;

/** Reads a note from the database. Anything unexpected is ignored and not passed on. */
function toEvent(note: Record<string, unknown>): LiveEvent | null {
  switch (note.type) {
    case 'message':
      return { type: 'message', chatId: String(note.chatId) };
    case 'project':
      return { type: 'project', projectId: String(note.projectId) };
    case 'chats':
    case 'invites':
      return { type: note.type };
    default:
      return null;
  }
}

/**
 * Listens to the private channel of whoever is logged in.
 *
 * Phones drop the connection of an app in the background, often without saying so. The channel is
 * therefore closed on purpose when the app leaves the screen or the phone goes offline, and opened
 * fresh afterwards. In between, the client reconnects by itself.
 */
export class Live implements LiveApi {
  private readonly listeners = new Set<(event: LiveEvent) => void>();
  private open: { userId: string; channel: RealtimeChannel } | null = null;
  private isActive = true;
  /** Opening and closing happen strictly one after the other. A socket cannot do both at once. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly client: Client,
    private readonly platform: Platform,
    private readonly sessions: Sessions,
  ) {
    platform.connection.subscribe(() => this.settle());
    platform.onActiveChange((isActive) => {
      this.isActive = isActive;
      this.settle();
    });
    // A new token can be what a channel was waiting for, after starting up without a connection.
    client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') this.settle();
    });
  }

  subscribe(listener: (event: LiveEvent) => void) {
    // Wrapped, so that the same function can listen twice and stop once.
    const entry = (event: LiveEvent) => listener(event);
    this.listeners.add(entry);
    this.settle();
    return () => {
      this.listeners.delete(entry);
      this.settle();
    };
  }

  private emit(event: LiveEvent): void {
    this.listeners.forEach((listener) => listener(event));
  }

  private async wantedUser(): Promise<string | null> {
    const canListen = this.isActive && this.platform.connection.isOnline();
    if (this.listeners.size === 0 || !canListen) return null;
    return this.sessions.userId().catch(() => null);
  }

  /** Makes the channel match what is wanted right now. Safe to call at any time. */
  private settle(): void {
    this.queue = this.queue.then(async () => {
      const userId = await this.wantedUser();
      if (userId === (this.open?.userId ?? null)) return;
      if (this.open) await this.closeChannel(this.open.channel);
      if (userId) await this.openChannel(userId);
    });
  }

  private async openChannel(userId: string): Promise<void> {
    // Joining a private channel needs the token to be in place first.
    await this.client.realtime.setAuth();
    const channel = this.client.channel(`user:${userId}`, { config: { private: true } });
    this.open = { userId, channel };
    channel
      .on('broadcast', { event: 'change' }, ({ payload }) => {
        const event = toEvent(payload as Record<string, unknown>);
        if (event) this.emit(event);
      })
      .subscribe((status) => {
        // Also the first time: something may have changed while the channel was still opening.
        if (status === 'SUBSCRIBED') this.emit({ type: 'reconnected' });
        if (status === 'CLOSED' && this.open?.channel === channel) this.reopenLater();
      });
  }

  private async closeChannel(channel: RealtimeChannel): Promise<void> {
    this.open = null;
    await this.client.removeChannel(channel);
    await this.client.realtime.disconnect();
  }

  /** The client reconnects after an error, but not after the server closes a channel. */
  private reopenLater(): void {
    this.open = null;
    setTimeout(() => this.settle(), REOPEN_AFTER_MS);
  }
}
