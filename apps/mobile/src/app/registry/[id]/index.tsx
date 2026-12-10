import { formatMoney, type Currency } from '@gift/shared';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, Card, colors, ErrorText, Heading, Loading, ProgressBar } from '@/components/ui';
import { formatDate } from '@/lib/registry';
import { shareLink, supabase } from '@/lib/supabase';

interface Registry { id: string; title: string; slug: string; currency: Currency; event_date: string | null }
interface Total { wish_id: string; name: string; target_minor: number; raised_minor: number; gift_count: number }
interface Msg { wish_name: string; alias: string; message: string | null; created_at: string }

export default function OwnerRegistry() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [totals, setTotals] = useState<Total[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    const [r, t, m] = await Promise.all([
      supabase.from('registries').select('id, title, slug, currency, event_date').eq('id', id).single(),
      supabase.rpc('owner_wish_totals', { p_registry_id: id }),
      supabase.rpc('owner_messages', { p_registry_id: id }),
    ]);
    setRefreshing(false);
    const err = r.error ?? t.error ?? m.error;
    if (err) return setError(err.message);
    setError(null);
    setRegistry(r.data as Registry);
    setTotals(((t.data as Total[]) ?? []).map((x) => ({ ...x, raised_minor: Number(x.raised_minor), gift_count: Number(x.gift_count) })));
    setMessages((m.data as Msg[]) ?? []);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!registry) return error ? <View style={{ padding: 20 }}><ErrorText message={error} /></View> : <Loading />;

  const raised = totals.reduce((s, t) => s + t.raised_minor, 0);
  const funded = totals.filter((t) => t.raised_minor >= t.target_minor).length;
  const link = shareLink(registry.slug);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <Stack.Screen options={{ title: registry.title }} />
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      >
        {registry.event_date ? <Body muted>{formatDate(registry.event_date)}</Body> : null}
        <View style={styles.stats}>
          <Card>
            <Text style={styles.big}>{formatMoney(raised, registry.currency)}</Text>
            <Text style={styles.meta}>raised so far</Text>
          </Card>
          <Card>
            <Text style={styles.big}>{funded} of {totals.length}</Text>
            <Text style={styles.meta}>wishes fully funded</Text>
          </Card>
        </View>
        <Body muted>Only you can see these amounts. Guests never see how much anything has raised.</Body>

        <Heading>Wishes</Heading>
        {totals.length === 0 ? <Body muted>Post your first wish so guests have something to chip in for.</Body> : null}
        {totals.map((t) => (
          <Card key={t.wish_id}>
            <Text style={styles.name}>{t.name}</Text>
            <Text style={styles.meta}>
              {formatMoney(t.raised_minor, registry.currency)} of {formatMoney(t.target_minor, registry.currency)} · {t.gift_count} {t.gift_count === 1 ? 'gift' : 'gifts'}
            </Text>
            <ProgressBar fraction={t.raised_minor / t.target_minor} />
          </Card>
        ))}
        <Button label="Post a wish" variant="secondary" onPress={() => router.push(`/registry/${id}/add-wish`)} />

        <Heading>Messages</Heading>
        {messages.length === 0 ? <Body muted>Messages from guests will appear here, under the username they picked.</Body> : null}
        {messages.map((m, i) => (
          <Card key={`${m.created_at}-${i}`}>
            <Text style={styles.name}>{m.alias}</Text>
            <Text style={styles.meta}>Toward {m.wish_name}</Text>
            {m.message ? <Body>{m.message}</Body> : null}
          </Card>
        ))}

        <Heading>Share</Heading>
        <Card>
          <Text selectable style={styles.link}>{link}</Text>
        </Card>
        <Button
          label="Share link"
          onPress={() => Share.share({ message: `Here’s my registry for ${registry.title}: ${link}` })}
        />
        <ErrorText message={error} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 10 },
  big: { fontSize: 22, fontWeight: '600', color: colors.ink },
  name: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted },
  link: { fontSize: 15, color: colors.ink },
});
