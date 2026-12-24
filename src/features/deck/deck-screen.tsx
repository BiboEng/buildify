import { useState } from 'react';

import { LoadingView } from '@/components/states';
import type { MyProfile } from '@/domain/types';
import { useMe } from '@/queries/profiles';
import { useMyProjects } from '@/queries/projects';

import { Bench, BenchCard } from './bench';
import { Deck } from './deck';
import { canFindPeople, deckOptions, optionKey, type DeckOption } from './deck-choice';
import { DeckHeader } from './deck-header';
import { LoadFailed, NeedsProject } from './deck-messages';
import { DeckSwitcher } from './deck-switcher';

export function DeckScreen() {
  const me = useMe();
  // Only missing for a moment, while logging out.
  return me.data ? <Decks me={me.data} /> : null;
}

/** Works out which decks this person has, and which one they are looking at. */
function Decks({ me }: { me: MyProfile }) {
  const projects = useMyProjects();
  const [chosen, setChosen] = useState<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const choose = (option: DeckOption) => setChosen(optionKey(option));

  const options = deckOptions(me.intent, projects.data ?? []);
  const current = options.find((option) => optionKey(option) === chosen) ?? options[0] ?? null;
  const ownProject = options.find((option) => option.kind === 'hiring');
  const needsProject = projects.isSuccess && canFindPeople(me.intent, projects.data) && !ownProject;
  const canSwitch = options.length + (needsProject ? 1 : 0) > 1;

  return (
    <>
      {current ? (
        <Deck
          key={optionKey(current)}
          me={me}
          option={current}
          onSwitch={canSwitch ? () => setIsSwitching(true) : undefined}
          onFindPeople={ownProject ? () => choose(ownProject) : undefined}
        />
      ) : (
        <Bench header={<DeckHeader option={null} />}>
          {needsProject ? (
            <NeedsProject />
          ) : projects.isError ? (
            <LoadFailed
              error={projects.error}
              isTrying={projects.isFetching}
              onRetry={() => void projects.refetch()}
            />
          ) : (
            <BenchCard>
              <LoadingView label="Loading your projects" />
            </BenchCard>
          )}
        </Bench>
      )}
      <DeckSwitcher
        isOpen={isSwitching}
        onClose={() => setIsSwitching(false)}
        options={options}
        current={current}
        onChoose={choose}
        needsProject={needsProject}
      />
    </>
  );
}
