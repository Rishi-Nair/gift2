import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Body, Button, ErrorText, Field, Screen, Title } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function SignIn() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (error) return setError(error.message);
    setSent(true);
  }

  async function verify() {
    setError(null);
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) return setError('That code didn’t work. Check it, or send a new one.');
    router.replace(next && next.startsWith('/') ? (next as never) : '/');
  }

  return (
    <Screen
      footer={
        sent ? (
          <>
            <Button label="Sign in" onPress={verify} busy={busy} disabled={code.trim().length < 6} />
            <Button label="Use a different email" variant="secondary" onPress={() => { setSent(false); setCode(''); }} />
          </>
        ) : (
          <Button label="Email me a code" onPress={sendCode} busy={busy} />
        )
      }
    >
      <Title>{sent ? 'Check your email' : 'Sign in or sign up'}</Title>
      <Body muted>
        {sent
          ? `We sent a code to ${email.trim()}. Enter it below.`
          : 'No password needed. We’ll email you a code each time you sign in.'}
      </Body>
      {sent ? (
        <Field
          label="Code"
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={10}
          autoFocus
        />
      ) : (
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          autoFocus
        />
      )}
      <ErrorText message={error} />
    </Screen>
  );
}
