import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { AppText, Brand, Button, Card, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { NEEDS_PASSWORD_KEY, PENDING_EMAIL_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors, space, type } from '@/theme';

// mode=link: a guest saving her plan; confirming the email makes the account hers.
// mode=signup: classic sign-up (only when guest accounts are off); confirm, then sign in.
export default function CheckEmail() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; mode?: string }>();
  const email = params.email || storeGet(PENDING_EMAIL_KEY) || '';
  const mode = params.mode === 'signup' ? 'signup' : 'link';
  const [resent, setResent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  /** Asks Supabase for a fresh session: once the link is opened the account is no longer a guest. */
  const check = useCallback(
    async (manual: boolean) => {
      if (mode !== 'link') return;
      if (manual) setChecking(true);
      const { data, error } = await supabase.auth.refreshSession();
      if (manual) setChecking(false);
      const user = data.session?.user;
      if (!error && user && !user.is_anonymous && user.email) {
        storeSet(PENDING_EMAIL_KEY, null);
        storeSet(NEEDS_PASSWORD_KEY, '1');
        router.replace('/set-password');
      } else if (manual) {
        setNote('Not confirmed yet. Tap the link in the email, then come back and try again.');
      }
    },
    [mode, router],
  );

  // Check again whenever she comes back to the app from her mail app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check(false);
    });
    const t = setTimeout(() => check(false), 0);
    return () => {
      sub.remove();
      clearTimeout(t);
    };
  }, [check]);

  const resend = async () => {
    if (!email) return;
    setNote(null);
    const { error } = await supabase.auth.resend({ type: mode === 'link' ? 'email_change' : 'signup', email });
    if (error) setNote(error.message);
    else setResent(true);
  };

  return (
    <Screen
      footer={
        <>
          {mode === 'link' ? (
            <Button label="I’ve confirmed my email" onPress={() => check(true)} loading={checking} />
          ) : (
            <Button label="I’ve confirmed, sign me in" onPress={() => router.replace({ pathname: '/sign-in', params: { email } })} />
          )}
          <Button label={resent ? 'Email sent again' : 'Send the email again'} variant="quiet" onPress={resend} disabled={resent} />
          {mode === 'link' ? <Button label="Use a different email" variant="quiet" onPress={() => router.replace('/create-account')} /> : null}
          {mode === 'link' ? <Button label="Continue to my plan, I’ll confirm later" variant="quiet" onPress={() => router.replace('/workout')} /> : null}
        </>
      }
    >
      <AppText variant="title" accessibilityRole="header">
        Confirm your email
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        We sent a link to <AppText variant="bodyStrong">{email || 'your inbox'}</AppText>. Tap it to confirm it’s you, then come back to <Brand name="Allbody Plus" size={type.body.fontSize} />.
      </AppText>
      <Card tone="pink">
        <AppText variant="bodyStrong">{mode === 'link' ? 'Almost saved' : 'Your answers are saved on this phone'}</AppText>
        <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.xs }}>
          {mode === 'link'
            ? 'Once your email is confirmed you’ll choose a password, so you can sign in on another phone. You can keep training meanwhile. If the link opens a web page instead of the app, that’s fine: just come back here.'
            : 'As soon as you sign in, we’ll build your plan from them.'}{' '}
          Can’t find it? Check your spam folder.
        </AppText>
      </Card>
      {note ? (
        <AppText color={colors.inkSoft} style={{ marginTop: space.md }} accessibilityLiveRegion="polite">
          {note}
        </AppText>
      ) : null}
    </Screen>
  );
}
