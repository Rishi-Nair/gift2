import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Body, Button, Card, colors, ErrorText, Field, Heading, Loading, Screen, Title } from '@/components/ui';
import { formatDate, type GuestRegistry } from '@/lib/registry';
import { supabase } from '@/lib/supabase';

export default function JoinRegistry() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const [registry, setRegistry] = useState<GuestRegistry | null>(null);
  const [alias, setAlias] = useState<string | null>(null);
  const [aliasInput, setAliasInput] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    // If it's your own registry, go to the owner view instead.
    const own = await supabase.from('registries').select('id').eq('slug', slug).maybeSingle();
    if (own.data) {
      router.replace(`/registry/${own.data.id}`);
      return;
    }
    const [view, mine] = await Promise.all([
      supabase.rpc('guest_registry_view', { p_slug: slug }),
      supabase.rpc('my_alias', { p_slug: slug }),
    ]);
    if (view.error) {
      setError(view.error.message);
      return setState('ready');
    }
    if (!view.data) return setState('missing');
    setRegistry(view.data as GuestRegistry);
    setAlias((mine.data as string | null) ?? null);
    setState('ready');
  }, [slug, router]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function join() {
    setError(null);
    setBusy(true);
    const { error } = await supabase.rpc('join_registry', { p_slug: slug, p_alias: aliasInput });
    setBusy(false);
    if (error) return setError(error.message);
    setAlias(aliasInput.trim());
  }

  if (state === 'loading') return <Loading />;
  if (state === 'missing' || !registry) {
    return (
      <Screen>
        <Title>Registry not found</Title>
        <Body muted>The link may be wrong, or the registry has been closed.</Body>
        <ErrorText message={error} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: registry.title }} />
      <Title>{registry.title}</Title>
      {registry.event_date ? <Body muted>{formatDate(registry.event_date)}</Body> : null}
      {registry.message ? (
        <Card>
          <Body>“{registry.message}”</Body>
          <Text style={styles.from}>{registry.recipient}</Text>
        </Card>
      ) : null}

      {alias ? (
        <>
          <Body muted>
            You’re giving as {alias}. {registry.recipient} only sees that name, never your real one, and never how much
            anyone gave.
          </Body>
          <Heading>Wishes</Heading>
          {registry.wishes.length === 0 ? <Body muted>No wishes posted yet. Check back soon.</Body> : null}
          {registry.wishes.map((w) => (
            <Card key={w.id}>
              <Text style={styles.name}>{w.name}</Text>
              {w.note ? <Text style={styles.meta}>{w.note}</Text> : null}
              <Text style={styles.meta}>{w.priority === 'must_have' ? 'Must have' : 'Nice to have'}</Text>
              <Button label="Chip in" onPress={() => router.push(`/give/${slug}/${w.id}`)} />
            </Card>
          ))}
        </>
      ) : (
        <>
          <Heading>Pick a username for this event</Heading>
          <Body muted>
            {registry.recipient} will see this name next to your message instead of your real name. You can use a
            different one for every event.
          </Body>
          <Field label="Username" placeholder="Secret Squirrel" value={aliasInput} onChangeText={setAliasInput} maxLength={30} />
          <Button label="Continue" onPress={join} busy={busy} disabled={aliasInput.trim().length < 2} />
        </>
      )}
      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted },
  from: { fontSize: 13, fontWeight: '600', color: colors.ink },
});
