import type { Currency } from '@gift/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Body, Button, Choice, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { makeSlug, OCCASIONS, type Occasion } from '@/lib/registry';
import { supabase } from '@/lib/supabase';

export default function NewRegistry() {
  const router = useRouter();
  const { session } = useAuth();
  const [title, setTitle] = useState('');
  const [recipient, setRecipient] = useState('');
  const [occasion, setOccasion] = useState<Occasion>('birthday');
  const [date, setDate] = useState('');
  const [message, setMessage] = useState('');
  const [currency, setCurrency] = useState<Currency>('GBP');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setError(null);
    if (!title.trim()) return setError('Give your registry a title.');
    if (!recipient.trim()) return setError('Add the name guests will see.');
    let eventDate: string | null = null;
    if (date.trim()) {
      const m = date.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!m) return setError('Enter the date as DD/MM/YYYY, or leave it blank.');
      eventDate = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    setBusy(true);
    // Retry with a new slug if the random one is already taken.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await supabase
        .from('registries')
        .insert({
          owner_id: session!.user.id,
          title: title.trim(),
          recipient_display_name: recipient.trim(),
          occasion,
          event_date: eventDate,
          message: message.trim() || null,
          currency,
          slug: makeSlug(title),
        })
        .select('id')
        .single();
      if (!error) {
        setBusy(false);
        router.replace(`/registry/${data.id}`);
        return;
      }
      if (error.code !== '23505') {
        setBusy(false);
        return setError(error.message);
      }
    }
    setBusy(false);
    setError('Something went wrong creating the link. Please try again.');
  }

  return (
    <Screen footer={<Button label="Create registry" onPress={create} busy={busy} />}>
      <Body muted>You can change all of this later.</Body>
      <Field label="Title" placeholder="Maya’s 30th birthday" value={title} onChangeText={setTitle} />
      <Field
        label="Name guests will see"
        placeholder="Maya"
        value={recipient}
        onChangeText={setRecipient}
        hint="Your name, or the person you’re collecting for."
      />
      <Choice label="Occasion" options={OCCASIONS} value={occasion} onChange={setOccasion} />
      <Field label="Date (optional)" placeholder="DD/MM/YYYY" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" />
      <Field label="Message to guests (optional)" value={message} onChangeText={setMessage} multiline />
      <Choice
        label="Currency"
        options={[{ id: 'GBP', label: '£ Pounds' }, { id: 'USD', label: '$ Dollars' }]}
        value={currency}
        onChange={setCurrency}
      />
      <ErrorText message={error} />
    </Screen>
  );
}
