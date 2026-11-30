import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/theme';

export default function CheckEmail() {
  const router = useRouter();
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const [resent, setResent] = useState(false);

  const resend = async () => {
    if (!email) return;
    await supabase.auth.resend({ type: 'signup', email });
    setResent(true);
  };

  return (
    <Screen
      footer={
        <>
          <Button label="I've confirmed, sign me in" onPress={() => router.replace({ pathname: '/sign-in', params: { email } })} />
          <Button label={resent ? 'Email sent again' : 'Send the email again'} variant="quiet" onPress={resend} disabled={resent} />
        </>
      }
    >
      <AppText variant="title" accessibilityRole="header">
        Check your email
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        We sent a confirmation link to {email || 'your inbox'}. Tap the link, then come back here and sign in.
      </AppText>
      <Card tone="pink">
        <AppText variant="bodyStrong">Your answers are saved on this phone</AppText>
        <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.xs }}>
          As soon as you sign in, we’ll build your plan from them. Can’t find the email? Check your spam folder.
        </AppText>
      </Card>
    </Screen>
  );
}
