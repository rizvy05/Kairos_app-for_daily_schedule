import React from 'react';
import { useRouter, type Href } from 'expo-router';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <StackScreen title="Not found" hideBack>
      <Card>
        <EmptyState
          icon="compass-outline"
          title="This moment is not on the map"
          message="The screen you were looking for does not exist. Head back to your day in KAIROS."
          actionLabel="Go to Home"
          onAction={() => router.replace('/(tabs)' as Href)}
        />
      </Card>
    </StackScreen>
  );
}
