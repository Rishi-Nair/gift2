import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Body, Button, Choice, ErrorText, Field, Screen } from '@/components/ui';
import { parseMoneyToMinor } from '@/lib/registry';
import { supabase } from '@/lib/supabase';

export default function AddWish() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [target, setTarget] = useState('');
  const [priority, setPriority] = useState<'must_have' | 'nice_to_have'>('nice_to_have');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!name.trim()) return setError('Say what you wish for.');
    const targetMinor = parseMoneyToMinor(target);
    if (!targetMinor || targetMinor < 100) return setError('Enter a target amount of at least 1.');
    setBusy(true);
    const { error } = await supabase.from('wishes').insert({
      registry_id: id,
      name: name.trim(),
      note: note.trim() || null,
      target_minor: targetMinor,
      priority,
    });
    setBusy(false);
    if (error) return setError(error.message);
    router.back();
  }

  return (
    <Screen footer={<Button label="Post wish" onPress={save} busy={busy} />}>
      <Body muted>Say what you’d love and roughly what it costs. Guests chip in any amount, and only you see the total.</Body>
      <Field label="What do you wish for?" placeholder="PS5" value={name} onChangeText={setName} />
      <Field label="Target amount" placeholder="480" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
      <Field label="A note for guests (optional)" value={note} onChangeText={setNote} multiline />
      <Choice
        label="How much do you want it?"
        options={[{ id: 'must_have', label: 'Must have' }, { id: 'nice_to_have', label: 'Nice to have' }]}
        value={priority}
        onChange={setPriority}
      />
      <ErrorText message={error} />
    </Screen>
  );
}
