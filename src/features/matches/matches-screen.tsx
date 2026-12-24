import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, InlineError, LoadingView } from '@/components/states';
import { EmptyToolbox } from '@/components/workshop/toolbox';
import type { Chat, DirectChat, Invite } from '@/domain/types';
import { useJoinedSheet } from '@/features/teams/joined-sheet';
import { useSession } from '@/providers/session';
import { useChats } from '@/queries/chats';
import { useMe } from '@/queries/profiles';
import { useInvites } from '@/queries/teams';
import { colors, space } from '@/theme';

import { ChatListRow } from './chat-list-row';
import { InviteCard } from './invite-card';
import { MatchTray } from './match-tray';

const isNewMatch = (chat: Chat): chat is DirectChat =>
  chat.kind === 'direct' && chat.lastMessage === null;

/** The toolbox: invites on top, new matches in the tray, and the chats underneath. */
export function MatchesScreen() {
  const router = useRouter();
  const { userId } = useSession();
  const chats = useChats();
  const invites = useInvites();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { showJoined, joinedSheet } = useJoinedSheet();

  const refresh = async () => {
    setIsRefreshing(true);
    await Promise.all([chats.refetch(), invites.refetch()]);
    setIsRefreshing(false);
  };

  const all = chats.data ?? [];
  const pending = invites.data ?? [];
  const forMe = pending.filter((invite) => invite.to.id === userId);
  const newMatches = all.filter(isNewMatch);
  const started = all.filter((chat) => !isNewMatch(chat));

  // Without the invites, an empty toolbox could hide one that waits for an answer.
  if (!chats.data || (all.length === 0 && !invites.data)) {
    return (
      <Screen scrolls={false} safeBottom={false}>
        {chats.isError || invites.isError ? (
          <ErrorView error={chats.error ?? invites.error} onRetry={() => void refresh()} />
        ) : (
          <LoadingView label="Loading your matches" />
        )}
      </Screen>
    );
  }

  if (all.length === 0 && forMe.length === 0) {
    return (
      <Screen safeBottom={false}>
        <EmptyView
          art={<EmptyToolbox />}
          title="Your toolbox is empty"
          detail="When someone you like likes you back, you can write to them here."
          action={{ label: 'Find people and projects', onPress: () => router.navigate('/') }}
        />
        {joinedSheet}
      </Screen>
    );
  }

  return (
    <Screen scrolls={false} safeBottom={false}>
      <FlatList
        data={started}
        keyExtractor={(chat) => chat.id}
        renderItem={({ item }) => (
          <ChatListRow
            chat={item}
            myId={userId}
            waiting={pending.find(({ chatId, from }) => chatId === item.id && from.id === userId)}
          />
        )}
        ListHeaderComponent={
          <>
            {invites.isError && !invites.data ? (
              <View style={styles.failed}>
                <InlineError error={invites.error} />
                <Button
                  label="Load invites again"
                  variant="secondary"
                  loading={invites.isFetching}
                  onPress={() => void invites.refetch()}
                />
              </View>
            ) : null}
            {forMe.length > 0 ? <Invites invites={forMe} onJoined={showJoined} /> : null}
            {newMatches.length > 0 ? (
              <View>
                <SectionTitle>New matches</SectionTitle>
                <MatchTray matches={newMatches} />
              </View>
            ) : null}
            {started.length > 0 ? <SectionTitle>Chats</SectionTitle> : null}
          </>
        }
        ListEmptyComponent={
          newMatches.length > 0 ? (
            <AppText tone="quiet" style={styles.hint}>
              Open a match to write the first message.
            </AppText>
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.lit}
            colors={[colors.lit]}
            progressBackgroundColor={colors.panel}
          />
        }
        contentContainerStyle={styles.list}
      />
      {joinedSheet}
    </Screen>
  );
}

function Invites({ invites, onJoined }: { invites: Invite[]; onJoined: (invite: Invite) => void }) {
  const { data: me } = useMe();
  return (
    <View style={styles.invites}>
      <SectionTitle>Waiting for your answer</SectionTitle>
      {invites.map((invite) => (
        <InviteCard
          key={invite.id}
          invite={invite}
          isMatch={me?.skills.includes(invite.skill) ?? false}
          onJoined={onJoined}
        />
      ))}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <AppText variant="heading" style={styles.title}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: space.xl },
  title: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  invites: { borderBottomWidth: 1, borderBottomColor: colors.line },
  hint: { padding: space.lg },
  failed: { gap: space.sm, padding: space.lg },
});
