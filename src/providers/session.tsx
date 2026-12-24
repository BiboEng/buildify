import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { api } from '@/api';
import type { Session } from '@/domain/types';
import { queryClient } from '@/queries/client';
import { useLiveUpdates } from '@/queries/live';
import { outbox } from '@/queries/outbox';

type SessionState =
  { status: 'loading' } | { status: 'signed_out' } | { status: 'signed_in'; session: Session };

const SessionContext = createContext<SessionState>({ status: 'loading' });

/** Whether someone is logged in, without assuming that they are. */
export function useSessionState(): SessionState {
  return use(SessionContext);
}

/** The logged-in person. Only for screens behind the log in. */
export function useSession(): Session {
  const state = use(SessionContext);
  if (state.status !== 'signed_in') throw new Error('useSession needs someone to be logged in');
  return state.session;
}

const toState = (session: Session | null): SessionState =>
  session ? { status: 'signed_in', session } : { status: 'signed_out' };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const userId = state.status === 'signed_in' ? state.session.userId : null;

  useEffect(() => {
    let isCurrent = true;
    api.auth.getSession().then(
      (session) => isCurrent && setState(toState(session)),
      () => isCurrent && setState({ status: 'signed_out' }),
    );
    const unsubscribe = api.auth.onChange((session) => {
      isCurrent = false;
      if (!session) {
        // Nothing of one account may still be there for the next person to log in.
        queryClient.clear();
        outbox.clear();
      }
      setState(toState(session));
    });
    return () => {
      isCurrent = false;
      unsubscribe();
    };
  }, []);

  useLiveUpdates(userId);
  return <SessionContext value={state}>{children}</SessionContext>;
}
