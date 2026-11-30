import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

// Decides where to send her when the app opens.
export default function Gate() {
  const { session, loading } = useAuth();
  const [hasPlan, setHasPlan] = useState<boolean | null>(null);

  useEffect(() => {
    if (!session) return;
    supabase
      .from('user_plans')
      .select('id')
      .eq('is_active', true)
      .maybeSingle()
      .then(({ data }) => setHasPlan(!!data));
  }, [session]);

  if (loading || (session && hasPlan === null)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush }}>
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      </View>
    );
  }
  if (!session) return <Redirect href="/welcome" />;
  return <Redirect href={hasPlan ? '/workout' : '/building'} />;
}
