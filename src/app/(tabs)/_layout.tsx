import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { StreakPopup } from '@/components/StreakPopup';
import { TabBar } from '@/components/TabBar';
import { View, ActivityIndicator } from 'react-native';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { useBackgroundSync } from '@/lib/useBackgroundSync';
import { colors } from '@/theme';

export default function TabsLayout() {
  const { session, loading } = useAuth();
  const access = useAccess();
  useBackgroundSync(!!session && access.status === 'active');
  if (loading) return null;
  if (!session) return <Redirect href="/welcome" />;
  if (access.status === 'loading')
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush }}>
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      </View>
    );
  // No subscription or trial (or we couldn't confirm one): the paywall, nothing else.
  if (access.status !== 'active') return <Redirect href="/paywall" />;

  return (
    <>
    <StreakPopup />
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.blush } }}
    >
      <Tabs.Screen name="workout" options={{ title: 'Workout' }} />
      <Tabs.Screen name="exercises" options={{ title: 'Exercises' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
    </>
  );
}
