import type { Api, LiveEvent } from '@/api/contract';
import { ApiError, type ErrorCode } from '@/domain/errors';
import type { NotificationPath, NotificationState, Session } from '@/domain/types';

import { DEMO_RESET_CODE, DemoBackend } from './backend';
import { SampleCrew } from './sample-crew';
import { addSampleData, DEMO_LOGIN } from './sample-data';
import { emptyStore } from './store';

interface DemoOptions {
  /** How long every call takes, so loading states can be seen. */
  latencyMs?: number;
  now?: () => number;
  /** Set to false for a backend with nobody in it. */
  withSampleData?: boolean;
  images?: Record<string, string>;
}

/** Lets tests and screenshots put the demo into states that are hard to reach by hand. */
export interface DemoControls {
  readonly backend: DemoBackend;
  /** Makes the next calls to a method fail, for example `fail('chats.send', 'offline')`. */
  fail(method: string, code: ErrorCode, times?: number): void;
  /** Leaves calls to a method waiting until `clearFaults`, to look at a loading state. */
  hang(method: string): void;
  clearFaults(): void;
  setOnline(online: boolean): void;
  setLatency(ms: number): void;
  /** Pretends that this phone can get notifications, and what its owner answers when asked. */
  allowNotifications(state: NotificationState, answer?: NotificationState): void;
  tapNotification(path: NotificationPath): void;
}

export type DemoApi = Api & { controls: DemoControls };

export function createDemoApi({
  latencyMs = 0,
  now = Date.now,
  withSampleData = true,
  images = {},
}: DemoOptions = {}): DemoApi {
  let nextId = 1;
  const store = emptyStore();
  const backend = new DemoBackend({ store, now, newId: () => `demo-${nextId++}` });
  const crew = new SampleCrew(backend, (task, delayMs) => setTimeout(task, delayMs));
  if (withSampleData) addSampleData(store, { now: now(), images });

  let session: Session | null = null;
  let isOnline = true;
  let latency = latencyMs;
  const sessionListeners = new Set<(session: Session | null) => void>();
  const liveListeners = new Set<(event: LiveEvent) => void>();
  const connectionListeners = new Set<() => void>();
  const tapListeners = new Set<(path: NotificationPath) => void>();
  // The demo has nobody to send them, so there are none unless a test asks for it.
  let notifications: { state: NotificationState; answer: NotificationState } | null = null;
  let wasOffered = false;
  const failures = new Map<string, { code: ErrorCode; times: number }>();
  const hanging = new Map<string, (() => void)[]>();

  const emit = (event: LiveEvent) => {
    if (isOnline) liveListeners.forEach((listener) => listener(event));
  };
  backend.onEvent = (personId, event) => {
    if (personId === session?.userId) emit(event);
  };
  backend.onActivity = (activity) => crew.react(activity);

  const setSession = (next: Session | null) => {
    session = next;
    sessionListeners.forEach((listener) => listener(next));
  };

  /** Every call goes through here, so they are all as slow and as fallible as a real one. */
  const call = async <Result>(method: string, task: () => Result): Promise<Result> => {
    if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency));
    const waiting = hanging.get(method);
    if (waiting) await new Promise<void>((resolve) => waiting.push(resolve));
    if (!isOnline) throw new ApiError('offline');

    const failure = failures.get(method);
    if (failure && failure.times > 0) {
      failure.times -= 1;
      throw new ApiError(failure.code);
    }
    return task();
  };

  const callAs = <Result>(method: string, task: (me: string) => Result): Promise<Result> =>
    call(method, () => {
      if (!session) throw new ApiError('signed_out');
      return task(session.userId);
    });

  return {
    mode: 'demo',
    demoAccount: withSampleData ? DEMO_LOGIN : null,
    demoResetCode: DEMO_RESET_CODE,

    auth: {
      getSession: async () => session,
      onChange: (listener) => {
        sessionListeners.add(listener);
        return () => sessionListeners.delete(listener);
      },
      signUp: ({ email, password }) =>
        call('auth.signUp', () => {
          const user = backend.signUp({ email, password });
          setSession({ userId: user.id, email });
          return 'signed_in';
        }),
      logIn: (input) =>
        call('auth.logIn', () => {
          const user = backend.logIn(input);
          setSession({ userId: user.id, email: user.email });
        }),
      hasGoogle: true,
      logInWithGoogle: () =>
        call('auth.logInWithGoogle', () => {
          const user = backend.logInWithGoogle();
          setSession({ userId: user.id, email: user.email });
          return 'signed_in';
        }),
      requestPasswordReset: () => call('auth.requestPasswordReset', () => undefined),
      resetPassword: (input) =>
        call('auth.resetPassword', () => {
          const user = backend.resetPassword(input);
          setSession({ userId: user.id, email: user.email });
        }),
      logOut: () => call('auth.logOut', () => setSession(null)),
      deleteAccount: () =>
        callAs('auth.deleteAccount', (me) => {
          backend.deleteAccount(me);
          setSession(null);
        }),
    },

    profiles: {
      me: () => callAs('profiles.me', (me) => backend.myProfile(me)),
      get: (personId) => callAs('profiles.get', (me) => backend.profile(me, personId)),
      update: (changes) => callAs('profiles.update', (me) => backend.updateProfile(me, changes)),
      completeStep: (step, changes) =>
        callAs('profiles.completeStep', (me) => backend.completeStep(me, step, changes)),
    },

    projects: {
      mine: () => callAs('projects.mine', (me) => backend.myProjects(me)),
      get: (projectId) => callAs('projects.get', (me) => backend.project(me, projectId)),
      create: (input, partner) =>
        callAs('projects.create', (me) => backend.createProject(me, input, partner)),
      update: (projectId, input) =>
        callAs('projects.update', (me) => backend.updateProject(me, projectId, input)),
      setStatus: (projectId, status) =>
        callAs('projects.setStatus', (me) => backend.setProjectStatus(me, projectId, status)),
    },

    deck: {
      cards: (context) => callAs('deck.cards', (me) => backend.deck(me, context)),
      swipe: (input) => callAs('deck.swipe', (me) => backend.swipe(me, input)),
      undo: (target) => callAs('deck.undo', (me) => backend.undoSwipe(me, target)),
    },

    chats: {
      list: () => callAs('chats.list', (me) => backend.chats(me)),
      get: (chatId) => callAs('chats.get', (me) => backend.chat(me, chatId)),
      messages: (chatId, cursor) =>
        callAs('chats.messages', (me) => backend.messages(me, chatId, cursor)),
      send: (input) => callAs('chats.send', (me) => backend.send(me, input)),
      markRead: (chatId) => callAs('chats.markRead', (me) => backend.markRead(me, chatId)),
      markMatchesSeen: (matchIds) =>
        callAs('chats.markMatchesSeen', (me) => backend.markMatchesSeen(me, matchIds)),
    },

    teams: {
      invites: () => callAs('teams.invites', (me) => backend.invites(me)),
      invite: (input) => callAs('teams.invite', (me) => backend.invite(me, input)),
      answer: (inviteId, accept) =>
        callAs('teams.answer', (me) => backend.answerInvite(me, inviteId, accept)),
      cancel: (inviteId) => callAs('teams.cancel', (me) => backend.cancelInvite(me, inviteId)),
      leave: (projectId) => callAs('teams.leave', (me) => backend.leaveProject(me, projectId)),
      remove: (projectId, personId) =>
        callAs('teams.remove', (me) => backend.removeMember(me, projectId, personId)),
    },

    safety: {
      unmatch: (matchId) => callAs('safety.unmatch', (me) => backend.unmatch(me, matchId)),
      block: (personId) => callAs('safety.block', (me) => backend.block(me, personId)),
      unblock: (personId) => callAs('safety.unblock', (me) => backend.unblock(me, personId)),
      blocked: () => callAs('safety.blocked', (me) => backend.blockedPeople(me)),
      report: (input) => callAs('safety.report', (me) => backend.report(me, input)),
    },

    live: {
      subscribe: (listener) => {
        liveListeners.add(listener);
        return () => liveListeners.delete(listener);
      },
    },

    notifications: {
      get isAvailable() {
        return notifications !== null;
      },
      state: () => call('notifications.state', () => notifications?.state ?? 'off'),
      turnOn: () =>
        call('notifications.turnOn', () => {
          if (notifications) notifications.state = notifications.answer;
          return notifications?.state ?? 'off';
        }),
      takeOffer: () => {
        const isFirst = !wasOffered;
        wasOffered = true;
        return isFirst;
      },
      onOpen: (listener) => {
        tapListeners.add(listener);
        return () => tapListeners.delete(listener);
      },
    },

    connection: {
      isOnline: () => isOnline,
      subscribe: (listener) => {
        connectionListeners.add(listener);
        return () => connectionListeners.delete(listener);
      },
    },

    controls: {
      backend,
      fail: (method, code, times = 1) => failures.set(method, { code, times }),
      hang: (method) => hanging.set(method, hanging.get(method) ?? []),
      clearFaults: () => {
        failures.clear();
        const waiting = [...hanging.values()].flat();
        hanging.clear();
        waiting.forEach((resume) => resume());
      },
      setOnline: (online) => {
        if (online === isOnline) return;
        isOnline = online;
        connectionListeners.forEach((listener) => listener());
        if (online) emit({ type: 'reconnected' });
      },
      setLatency: (ms) => {
        latency = ms;
      },
      allowNotifications: (state, answer = 'on') => {
        notifications = { state, answer };
      },
      tapNotification: (path) => tapListeners.forEach((listener) => listener(path)),
    },
  };
}
