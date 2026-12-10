import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, Card, colors, ErrorText, Field, Heading } from '@/components/ui';
import { formatDate, slugFromInput } from '@/lib/registry';
import { supabase } from '@/lib/supabase';

interface OwnRegistry { id: string; title: string; event_date: string | null; slug: string }
interface Joined { slug: string; title: string; recipient: string; event_date: string | null; alias: string }

export default function Home() {
  const router = useRouter();
  const [own, setOwn] = useState<OwnRegistry[]>([]);
  const [joined, setJoined] = useState<Joined[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    const [a, b] = await Promise.all([
      supabase.from('registries').select('id, title, event_date, slug').order('created_at', { ascending: false }),
      supabase.rpc('my_joined_registries'),
    ]);
    setRefreshing(false);
    if (a.error || b.error) return setError((a.error ?? b.error)!.message);
    setError(null);
    setOwn(a.data ?? []);
    setJoined((b.data as Joined[]) ?? []);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  function openLink() {
    const slug = slugFromInput(link);
    if (!slug) return setError('Paste the link someone shared with you.');
    setLink('');
    router.push(`/join/${slug}`);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
        keyboardShouldPersistTaps="handled"
      >
        <Heading>Your registries</Heading>
        {own.length === 0 ? (
          <Body muted>You haven’t made one yet. Create one for your next occasion.</Body>
        ) : (
          own.map((r) => (
            <Card key={r.id} onPress={() => router.push(`/registry/${r.id}`)}>
              <Text style={styles.name}>{r.title}</Text>
              {r.event_date ? <Text style={styles.meta}>{formatDate(r.event_date)}</Text> : null}
            </Card>
          ))
        )}
        <Button label="Create a registry" onPress={() => router.push('/registry/new')} />

        <View style={{ height: 8 }} />
        <Heading>Giving to</Heading>
        {joined.length === 0 ? (
          <Body muted>Registries you join from a friend’s link show up here.</Body>
        ) : (
          joined.map((j) => (
            <Card key={j.slug} onPress={() => router.push(`/join/${j.slug}`)}>
              <Text style={styles.name}>{j.title}</Text>
              <Text style={styles.meta}>Giving as {j.alias}</Text>
            </Card>
          ))
        )}
        <Field label="Got a link?" placeholder="Paste it here" value={link} onChangeText={setLink} autoCapitalize="none" />
        <Button label="Open link" variant="secondary" onPress={openLink} />
        <ErrorText message={error} />

        <View style={{ height: 16 }} />
        <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted },
});
