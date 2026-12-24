import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';

import { api } from '@/api';
import { errorCode, type ErrorCode } from '@/domain/errors';
import type { Message, Timestamp } from '@/domain/types';

/** A message on this phone that the server has not confirmed yet. */
export interface OutgoingMessage {
  id: string;
  chatId: string;
  body: string;
  createdAt: Timestamp;
  /** Null while it is being sent. */
  failure: ErrorCode | null;
}

type OnSent = (message: Message) => void;

/**
 * How long to wait before trying again by itself when the server did not answer, although the phone
 * has a connection. After the last one it is up to the person who wrote the message.
 */
export const RETRY_AFTER_MS = [5_000, 20_000, 60_000];

/**
 * Keeps unsent messages outside the chat screen, so they survive going back and forth. Each one
 * keeps its id when it is retried, so it can never be posted twice.
 */
class Outbox {
  private messages: readonly OutgoingMessage[] = [];
  /** One line per chat, so a quick second message cannot overtake the first. */
  private readonly queues = new Map<string, Promise<void>>();
  private readonly listeners = new Set<() => void>();
  /** How often each message was tried again by itself. */
  private readonly retries = new Map<string, number>();
  onSent: OnSent = () => {};

  constructor() {
    api.connection.subscribe(() => {
      if (!api.connection.isOnline()) return;
      this.messages.filter((message) => message.failure === 'offline').forEach(this.deliver);
    });
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = () => this.messages;

  send(chatId: string, body: string): void {
    const createdAt = new Date().toISOString();
    const message = { id: randomUUID(), chatId, body, createdAt, failure: null };
    this.update([...this.messages, message]);
    this.deliver(message);
  }

  retry(messageId: string): void {
    const message = this.messages.find((item) => item.id === messageId);
    if (message?.failure) this.deliver(message);
  }

  discard(messageId: string): void {
    this.retries.delete(messageId);
    this.update(this.messages.filter((message) => message.id !== messageId));
  }

  clear(): void {
    this.retries.clear();
    this.update([]);
  }

  private update(messages: readonly OutgoingMessage[]): void {
    this.messages = messages;
    this.listeners.forEach((listener) => listener());
  }

  private readonly setFailure = (messageId: string, failure: ErrorCode | null) => {
    this.update(
      this.messages.map((message) =>
        message.id === messageId ? { ...message, failure } : message,
      ),
    );
  };

  private readonly deliver = (message: OutgoingMessage) => {
    this.setFailure(message.id, null);
    const before = this.queues.get(message.chatId) ?? Promise.resolve();
    this.queues.set(
      message.chatId,
      before.then(() => this.post(message)),
    );
  };

  private async post({ id, chatId, body }: OutgoingMessage): Promise<void> {
    const isStillWanted = this.messages.some((message) => message.id === id);
    if (!isStillWanted) return;
    try {
      const message = await api.chats.send({ id, chatId, body });
      // Added to the chat before it leaves the outbox, so it never blinks out of view.
      this.onSent(message);
      this.discard(id);
    } catch (error) {
      this.setFailure(id, errorCode(error));
      // Without a connection it goes out when there is one again.
      if (errorCode(error) === 'offline' && api.connection.isOnline()) this.retryLater(id);
    }
  }

  private retryLater(messageId: string): void {
    const count = this.retries.get(messageId) ?? 0;
    const delay = RETRY_AFTER_MS[count];
    const isStillThere = this.messages.some((message) => message.id === messageId);
    if (delay === undefined || !isStillThere) return;
    this.retries.set(messageId, count + 1);
    // Does nothing if it was sent, deleted or is on its way by then.
    setTimeout(() => this.retry(messageId), delay);
  }
}

export const outbox = new Outbox();

/** Newest first, like the messages they sit on top of. */
export function useOutgoing(chatId: string): OutgoingMessage[] {
  const messages = useSyncExternalStore(outbox.subscribe, outbox.getSnapshot);
  return messages.filter((message) => message.chatId === chatId).reverse();
}
