import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors, Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';

function Gate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const onSignIn = segments[0] === 'sign-in';
    if (!session && !onSignIn) {
      // Keep where they were heading (such as a share link) to return after sign-in.
      const next = '/' + segments.join('/');
      router.replace({ pathname: '/sign-in', params: next !== '/' ? { next } : {} });
    } else if (session && onSignIn) {
      router.replace('/');
    }
  }, [session, loading, segments, router]);

  if (loading) return <Loading />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.accent,
        headerTitleStyle: { color: colors.ink },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Your registries' }} />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in', headerBackVisible: false }} />
      <Stack.Screen name="registry/new" options={{ title: 'New registry', presentation: 'modal' }} />
      <Stack.Screen name="registry/[id]/index" options={{ title: 'Registry' }} />
      <Stack.Screen name="registry/[id]/add-wish" options={{ title: 'Post a wish', presentation: 'modal' }} />
      <Stack.Screen name="join/[slug]" options={{ title: 'Registry' }} />
      <Stack.Screen name="give/[slug]/[wishId]" options={{ title: 'Chip in' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Gate />
    </AuthProvider>
  );
}
