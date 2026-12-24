import { Stack, useRouter } from 'expo-router';

import { EmptyView } from '@/components/states';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <EmptyView
        title="There's nothing at this address"
        detail="The link may be old or mistyped."
        action={{ label: 'Go to the deck', onPress: () => router.replace('/') }}
      />
    </>
  );
}
