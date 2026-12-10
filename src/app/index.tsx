import { Href, Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AccessStatus, useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NEEDS_PASSWORD_KEY, PENDING_EMAIL_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors } from '@/theme';

// Decides where to send her when the app opens.
//   no account                 → welcome
//   no plan yet                → build it
//   no active subscription or trial → paywall (no registration needed: Apple guideline 5.1.1)
//   just confirmed her email   → set password
//   member still a guest       → save the plan to her email (required, after purchase)
//   otherwise                  → the app
// Access is checked with our server every time; if it can't be reached she stays on the paywall.
export default function Gate() {
  const { session, loading } = useAuth();
  const access = useAccess();
  const [hasPlan, setHasPlan] = useState<boolean | null>(null);

  useEffect(() => {
    if (!session) return;
    (async () => {
      // A guest who tapped the confirmation link becomes a full account once her session refreshes.
      if (session.user.is_anonymous && storeGet(PENDING_EMAIL_KEY)) {
        const { data } = await supabase.auth.refreshSession();
        if (data.session && !data.session.user.is_anonymous) {
          storeSet(PENDING_EMAIL_KEY, null);
          storeSet(NEEDS_PASSWORD_KEY, '1');
        }
      }
      const { data } = await supabase.from('user_plans').select('id').eq('is_active', true).maybeSingle();
      setHasPlan(!!data);
    })();
  }, [session]);

  if (loading || (session && (hasPlan === null || (hasPlan && access.status === 'loading')))) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush }}>
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      </View>
    );
  }
  return <Redirect href={nextStop(!!session, !!hasPlan, access.status, !!session?.user.is_anonymous)} />;
}

function nextStop(signedIn: boolean, hasPlan: boolean, access: AccessStatus, guest: boolean): Href {
  if (!signedIn) return '/welcome';
  if (!hasPlan) return '/building';
  if (storeGet(NEEDS_PASSWORD_KEY)) return '/set-password';
  if (access !== 'active') return '/paywall';
  // She's a member: her plan must be saved to her email before she goes on.
  return guest ? '/create-account' : '/workout';
}
