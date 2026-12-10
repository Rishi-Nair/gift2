import { calculateCheckout, formatMoney, MIN_GIFT_MINOR } from '@gift/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Choice, colors, ErrorText, Field, Loading, Screen, Title } from '@/components/ui';
import { parseMoneyToMinor, type GuestRegistry } from '@/lib/registry';
import { supabase } from '@/lib/supabase';

const PRESETS = ['10', '20', '50', '100'] as const;
const TIPS = ['0', '100', '200'] as const;

export default function Give() {
  const { slug, wishId } = useLocalSearchParams<{ slug: string; wishId: string }>();
  const [registry, setRegistry] = useState<GuestRegistry | null>(null);
  const [preset, setPreset] = useState<string>('20');
  const [custom, setCustom] = useState('');
  const [tip, setTip] = useState<string>('0');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('guest_registry_view', { p_slug: slug }).then(({ data, error }) => {
      if (error) setError(error.message);
      else setRegistry(data as GuestRegistry);
    });
  }, [slug]);

  const wish = registry?.wishes.find((w) => w.id === wishId);
  const giftMinor = preset === 'other' ? parseMoneyToMinor(custom) : Number(preset) * 100;

  const breakdown = useMemo(() => {
    if (!registry || !giftMinor || giftMinor < MIN_GIFT_MINOR[registry.currency]) return null;
    return calculateCheckout({ currency: registry.currency, giftMinor, tipMinor: Number(tip) });
  }, [registry, giftMinor, tip]);

  if (!registry) return error ? <Screen><ErrorText message={error} /></Screen> : <Loading />;
  if (!wish) return <Screen><Body>This wish is no longer on the registry.</Body></Screen>;

  const sym = registry.currency === 'GBP' ? '£' : '$';
  const money = (m: number) => formatMoney(m, registry.currency);

  return (
    <Screen
      footer={
        <>
          <Button
            label={breakdown ? `Pay ${money(breakdown.totalMinor)}` : 'Pay'}
            variant="dark"
            disabled
            onPress={() => {}}
          />
          <Text style={styles.note}>Payments are switched on in the next update.</Text>
        </>
      }
    >
      <Stack.Screen options={{ title: 'Chip in' }} />
      <Title>Chip in for the {wish.name}</Title>
      <Choice
        label="Your gift"
        options={[...PRESETS.map((p) => ({ id: p, label: `${sym}${p}` })), { id: 'other', label: 'Other' }]}
        value={preset}
        onChange={setPreset}
      />
      {preset === 'other' ? (
        <Field label={`Amount (${sym})`} value={custom} onChangeText={setCustom} keyboardType="decimal-pad" autoFocus />
      ) : null}
      <Choice
        label="Add a tip for the app? (optional)"
        options={TIPS.map((t) => ({ id: t, label: t === '0' ? 'No tip' : money(Number(t)) }))}
        value={tip}
        onChange={setTip}
      />
      <Field
        label={`Message for ${registry.recipient} (shown with your username)`}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={500}
      />
      {breakdown ? (
        <Card>
          <Row label={`Gift to ${registry.recipient}`} value={money(breakdown.giftMinor)} />
          <Row label="Card fee and service, rounded up" value={money(breakdown.serviceFeeMinor)} muted />
          <Row label="Tip" value={money(breakdown.tipMinor)} muted />
          <View style={styles.rule} />
          <Row label="Total" value={money(breakdown.totalMinor)} bold />
        </Card>
      ) : (
        <Body muted>Enter at least {money(MIN_GIFT_MINOR[registry.currency])}.</Body>
      )}
    </Screen>
  );
}

function Row({ label, value, muted, bold }: { label: string; value: string; muted?: boolean; bold?: boolean }) {
  const style = [styles.row, muted && { color: colors.muted }, bold && { fontWeight: '600' as const }];
  return (
    <View style={styles.rowWrap}>
      <Text style={style}>{label}</Text>
      <Text style={style}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rowWrap: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  row: { fontSize: 14, color: colors.ink },
  rule: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  note: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});
