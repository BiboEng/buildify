import { useRouter, type Href } from 'expo-router';
import { createContext, use, useState, type ReactNode } from 'react';

import { MatchMoment, type MatchNews } from './match-moment';
import { useMissedMatches } from './use-missed-matches';

export interface MatchToShow extends MatchNews {
  /** Where the main button goes. */
  path: Href;
  /** Runs once they have seen it, whichever button they pressed. */
  onSeen?: () => void;
}

type ShowMatch = (match: MatchToShow) => void;

const ShowMatchContext = createContext<ShowMatch | null>(null);

/** Plays the match moment. When one is already playing, the next waits for its turn. */
export function useShowMatch(): ShowMatch {
  const show = use(ShowMatchContext);
  if (!show) throw new Error('useShowMatch needs MatchMoments above it');
  return show;
}

/**
 * The one place that plays match moments, for the deck and for matches that happened while you were
 * away. iOS drops a second window that opens on top of the first, so they have to share one.
 */
export function MatchMoments({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [waiting, setWaiting] = useState<MatchToShow[]>([]);
  const show: ShowMatch = (match) => setWaiting((matches) => [...matches, match]);
  const current = waiting[0] ?? null;

  useMissedMatches(show);

  return (
    <ShowMatchContext value={show}>
      {children}
      <MatchMoment
        news={current}
        onClose={() => {
          current?.onSeen?.();
          setWaiting((matches) => matches.slice(1));
        }}
        onOpen={() => {
          if (!current) return;
          current.onSeen?.();
          // They chose where to go. Any others are still under Matches.
          setWaiting([]);
          router.navigate(current.path);
        }}
      />
    </ShowMatchContext>
  );
}
