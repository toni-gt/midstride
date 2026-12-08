import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { AppText, Button, Card, shadow, TextField } from '@/components/ui';
import { circleError, CircleSummary, createCircle, joinCircle, myCircles } from '@/lib/engagement';
import { ensureNotificationPermission } from '@/lib/reminders';
import { colors, radius, space } from '@/theme';

/** Her circles, and where she starts one or joins a friend's with a code. */
export default function Circles() {
  return <CirclesHome />;
}

/** `embedded` shows it inside the My Circle tab; `onChanged` tells the tab she started, joined or opened one. */
export function CirclesHome({ embedded, onChanged }: { embedded?: boolean; onChanged?: (id: string, invite?: boolean) => void }) {
  const router = useRouter();
  const [list, setList] = useState<CircleSummary[] | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      myCircles()
        .then(setList)
        .catch(() => setList([]));
    }, []),
  );

  const create = async () => {
    setBusy('create');
    setError(null);
    try {
      const c = await createCircle(name.trim() || 'My circle');
      ensureNotificationPermission().catch(() => {});
      if (onChanged) onChanged(c.id, true);
      else router.replace(`/circle/${c.id}?invite=1`);
    } catch (e) {
      setError(circleError(e));
    } finally {
      setBusy(null);
    }
  };

  const join = async () => {
    setBusy('join');
    setError(null);
    try {
      const c = await joinCircle(code);
      ensureNotificationPermission().catch(() => {});
      if (onChanged) onChanged(c.id);
      else router.replace(`/circle/${c.id}`);
    } catch (e) {
      setError(circleError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Frame embedded={embedded}>
        <AppText color={colors.inkSoft}>
          A circle is up to 6 friends who keep each other going. You see each other’s week: how many days you promised and
          how many you showed up. Never your weights, body or photos.
        </AppText>

        {list === null ? <ActivityIndicator color={colors.salmonDeep} /> : null}
        {list?.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            onPress={() => router.push(`/circle/${c.id}`)}
            style={({ pressed }) => [styles.row, shadow, pressed && { opacity: 0.9 }]}
          >
            <View style={styles.icon}>
              <Ionicons name="people" size={22} color={colors.salmonDeep} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{c.name}</AppText>
              <AppText variant="small" color={colors.inkSoft}>
                {c.members} of 6{c.streak > 0 ? ` · 🔥 ${c.streak}-week circle streak` : ''}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.inkSoft} />
          </Pressable>
        ))}

        {error ? (
          <AppText color={colors.danger} accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}

        {(list?.length ?? 0) < 3 ? (
          <>
            <Card>
              <AppText variant="heading" style={{ marginBottom: space.sm }}>
                Join a friend’s circle
              </AppText>
              <TextField
                label="Circle code"
                value={code}
                onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="e.g. K7M2QD"
              />
              <Button label="Join" onPress={join} disabled={code.length !== 6} loading={busy === 'join'} style={{ marginTop: space.sm }} />
            </Card>
            <Card>
              <AppText variant="heading" style={{ marginBottom: space.sm }}>
                Start a circle
              </AppText>
              <TextField label="Circle name" value={name} onChangeText={(t) => setName(t.slice(0, 40))} placeholder="e.g. Gym Girls" />
              <Button label="Start my circle" variant="secondary" onPress={create} loading={busy === 'create'} style={{ marginTop: space.sm }} />
            </Card>
          </>
        ) : (
          <AppText variant="small" color={colors.inkSoft}>
            You’re in 3 circles, the most at once.
          </AppText>
        )}
    </Frame>
  );
}

function Frame({ embedded, children }: { embedded?: boolean; children: ReactNode }) {
  if (embedded) return <View style={{ gap: space.md }}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title="Circles" fallback="/workout" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.lg, paddingTop: space.sm, gap: space.md, maxWidth: 560, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
});
