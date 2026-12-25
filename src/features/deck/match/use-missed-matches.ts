import { useIsFocused, usePathname } from 'expo-router';
import { useEffect, useEffectEvent, useRef } from 'react';
import { AppState } from 'react-native';

import { newMatchesIn, useChats, useMarkMatchesSeen } from '@/queries/chats';
import { useMe } from '@/queries/profiles';

import type { MatchToShow } from './match-moments';
import { missedWords } from './match-words';

/**
 * Shows the matches that happened while someone was away: when the app opens or comes back, when
 * they return to the tabs, and when they open Matches.
 *
 * One that happens while they are using the app only counts on the Matches tab until then. Filling
 * the screen in the middle of a swipe or a message would be in the way.
 */
export function useMissedMatches(show: (match: MatchToShow) => void): void {
  const { data: chats, dataUpdatedAt, refetch } = useChats();
  const { data: me } = useMe();
  const { mutate: markSeen } = useMarkMatchesSeen();
  const isOnTabs = useIsFocused();
  const isOnMatches = usePathname() === '/matches';
  /** How new the list has to be before it is looked at. Null when there is nothing to look for. */
  const lookSince = useRef<number | null>(0);
  /** Also remembers the ones the server could not be told about, so none plays twice. */
  const shown = useRef(new Set<string>());

  const look = useEffectEvent(() => {
    if (!isOnTabs || !chats || !me || lookSince.current === null) return;
    if (dataUpdatedAt < lookSince.current) return;
    lookSince.current = null;

    const missed = newMatchesIn(chats).filter(({ id }) => !shown.current.has(id));
    const [newest] = missed;
    if (!newest) return;
    missed.forEach(({ id }) => shown.current.add(id));
    const isOne = missed.length === 1;
    show({
      key: newest.id,
      me,
      them: newest.person,
      ...missedWords(me, missed),
      openLabel: isOne ? 'Send a message' : 'See your matches',
      closeLabel: 'Not now',
      path: isOne ? `/chat/${newest.id}` : '/matches',
      onSeen: () => markSeen(missed),
    });
  });

  useEffect(() => {
    lookSince.current = 0;
    look();
  }, [isOnTabs, isOnMatches]);

  // A list that arrives later, because it was still loading or the phone was offline.
  const hasMe = me !== undefined;
  useEffect(() => {
    look();
  }, [dataUpdatedAt, hasMe]);

  useEffect(() => {
    let wasAway = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') wasAway = true;
      if (state !== 'active' || !wasAway) return;
      wasAway = false;
      lookSince.current = Date.now();
      void refetch();
    });
    return () => subscription.remove();
  }, [refetch]);
}
