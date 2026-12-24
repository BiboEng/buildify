import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Fact } from '@/components/list';
import { Avatar } from '@/components/photo';
import { PegHoles, ShadowBoard, useToolsPerRow } from '@/components/tools/shadow-board';
import { Tool } from '@/components/tools/tool';
import { LabelStrip } from '@/components/workshop/label-strip';
import { StageSticker } from '@/components/workshop/sticker';
import { StickyNote } from '@/components/workshop/sticky-note';
import { Tape } from '@/components/workshop/tape';
import { hoursLabel, placeLabel } from '@/domain/labels';
import { cardReasons } from '@/domain/ranking';
import { skillArea } from '@/domain/skills';
import type { DeckCard } from '@/domain/types';
import { useTextScale } from '@/lib/text-scale';
import { colors, radius, space } from '@/theme';

import { cardSlots } from './card-content';

/** The photo, or their board seen from close up when there is no photo. */
function CardPicture({ card, isTight }: { card: DeckCard; isTight: boolean }) {
  const url = card.kind === 'project' ? card.project.coverUrl : card.person.photoUrl;
  if (url) {
    return (
      <Image
        source={url}
        style={styles.image}
        contentFit="cover"
        // Faces are usually in the upper part, so a short card crops from the bottom.
        contentPosition={card.kind === 'person' ? { top: '22%', left: '50%' } : 'center'}
        transition={150}
      />
    );
  }
  const tools = [...new Set(cardSlots(card).map(({ skill }) => skillArea(skill).tool))];
  return (
    <View style={styles.noPicture}>
      <PegHoles />
      {tools.slice(0, 2).map((tool) => (
        <Tool
          key={tool}
          id={tool}
          state={card.kind === 'project' ? 'missing' : 'hung'}
          size={isTight ? 92 : 136}
        />
      ))}
    </View>
  );
}

/** "Same school, same city": one line that reads like a sentence and not like a list of labels. */
function sentence(reasons: string[]): string {
  const [first = '', ...rest] = reasons;
  return [first, ...rest.map((reason) => reason.charAt(0).toLowerCase() + reason.slice(1))].join(
    ', ',
  );
}

/** Below this height, at normal text size, the card keeps only what helps you decide. */
const ROOMY_HEIGHT = 500;

/**
 * One design for both projects and people. The label strip says which one this is.
 *
 * On a small phone, or with large text, the title and note get shorter and the lesser reasons go.
 * The tools always stay whole, because they are the quickest way to see whether it fits.
 */
export function SwipeCard({ card }: { card: DeckCard }) {
  const [height, setHeight] = useState(ROOMY_HEIGHT);
  const isTight = height / useTextScale() < ROOMY_HEIGHT;
  const slots = cardSlots(card);
  const visible = slots.slice(0, useToolsPerRow());
  const hidden = slots.length - visible.length;
  const [mainReason, ...otherReasons] = cardReasons(card);

  return (
    <View style={styles.card} onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>
      <View style={styles.picture}>
        <CardPicture card={card} isTight={isTight} />
        <LabelStrip kind={card.kind} style={styles.label} />
        {card.kind === 'project' ? (
          <StageSticker stage={card.project.stage} style={styles.stage} />
        ) : null}
      </View>

      <ScrollView
        style={styles.details}
        contentContainerStyle={styles.detailsContent}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          <AppText variant={isTight ? 'heading' : 'title'} numberOfLines={2} style={styles.fill}>
            {card.kind === 'project' ? card.project.title : card.person.name}
          </AppText>
          <Icon name="chevron-right" size={22} color={colors.quiet} />
        </View>

        <View style={styles.facts}>
          {card.kind === 'project' ? (
            <>
              <View style={styles.owner}>
                <Avatar person={card.project.owner} size={22} />
                <AppText variant="small" tone="quiet">
                  {card.project.owner.name}
                </AppText>
              </View>
              <Fact icon="pin">{placeLabel(card.project)}</Fact>
            </>
          ) : (
            <>
              <Fact icon="pin">{card.person.city}</Fact>
              <Fact icon="clock">{hoursLabel(card.person.hoursPerWeek)}</Fact>
            </>
          )}
        </View>

        <StickyNote variant="small" numberOfLines={isTight ? 2 : 3} style={styles.note}>
          {card.kind === 'project' ? card.project.pitch : card.person.bio}
        </StickyNote>

        <View style={styles.reasonRow}>
          <View style={styles.fill}>
            {mainReason ? (
              <AppText variant="strong" tone="lit">
                {mainReason}
              </AppText>
            ) : null}
            {otherReasons.length > 0 && !isTight ? (
              <AppText variant="small" tone="quiet">
                {sentence(otherReasons)}
              </AppText>
            ) : null}
          </View>
          {hidden > 0 ? (
            <AppText variant="small" tone="quiet">
              {`${hidden} more`}
            </AppText>
          ) : null}
        </View>
        <ShadowBoard slots={visible} toolSize={46} style={styles.tools} />
      </ScrollView>

      <Tape style={styles.tape} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: {
    flex: 1,
    borderRadius: radius.card,
    backgroundColor: colors.panel,
    boxShadow: '0 5px 10px rgba(0, 0, 0, 0.35)',
  },
  /** Takes whatever the details leave, which is about half on most phones. */
  picture: {
    flex: 1,
    minHeight: '30%',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.line,
  },
  image: {
    ...StyleSheet.absoluteFill,
    // Browsers start their own drag on images, which would cancel the swipe.
    pointerEvents: 'none',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  noPicture: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xl,
    overflow: 'hidden',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.line,
  },
  label: { position: 'absolute', left: 0, bottom: space.md },
  stage: { position: 'absolute', right: space.md, bottom: -space.md },
  details: { flexGrow: 0, flexShrink: 1 },
  detailsContent: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.xs },
  owner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { marginVertical: 2, paddingVertical: space.sm },
  reasonRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  tools: { marginHorizontal: -space.xs },
  tape: { position: 'absolute', top: -14, alignSelf: 'center', transform: [{ rotate: '-2deg' }] },
});
