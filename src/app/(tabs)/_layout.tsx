import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { StreakPopup } from '@/components/StreakPopup';
import { TabBar } from '@/components/TabBar';
import { View, ActivityIndicator } from 'react-native';
import { useEffect, useState } from 'react';
import { useAccess } from '@/lib/access';
import { fetchFresh, preloadAll } from '@/lib/appData';
import { Image } from 'expo-image';
import { allDemoThumbs } from '@/content/demos';
import { circleTabTitle } from '@/lib/engagement';
import { useAuth } from '@/lib/auth';
import { useBackgroundSync } from '@/lib/useBackgroundSync';
import { colors } from '@/theme';

export default function TabsLayout() {
  const { session, loading } = useAuth();
  const access = useAccess();
  const active = !!session && access.status === 'active';
  const [circleTitle, setCircleTitle] = useState('My Circle');
  // While the app opens (and her membership is checked), load everything the tabs show, all at once.
  const uid = session?.user.id;
  useEffect(() => {
    if (uid) preloadAll();
  }, [uid]);
  // Save every exercise's small photo on the phone now (about 1 MB in all), so lists and cards never wait.
  useEffect(() => {
    if (uid) Image.prefetch(allDemoThumbs(), 'memory-disk').catch(() => {});
  }, [uid]);
  // The circle tab carries her circle's name from the start; the tab keeps it current after that.
  useEffect(() => {
    if (!active) return;
    fetchFresh('circles')
      .then((l) => setCircleTitle(circleTabTitle(l)))
      .catch(() => {});
  }, [active]);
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
      <Tabs.Screen name="programs" options={{ title: 'Challenges' }} />
      <Tabs.Screen name="my-circle" options={{ title: circleTitle }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
    </>
  );
}
