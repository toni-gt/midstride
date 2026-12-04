import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArtBanner, DemoPair, ExerciseArt } from '@/components/art';
import { demoFor } from '@/content/demos';
import { AppText, Button, Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { CATEGORY_LABEL, EQUIPMENT_LABEL, ExerciseItem, loadExercise, loadPrefs, MUSCLE_LABEL, Pref, setPref } from '@/lib/library';
import { VERSION_LABEL } from '@/lib/plan';
import { colors, radius, space } from '@/theme';

const LEVEL_LABEL: Record<number, string> = { 1: 'Easier', 2: 'Standard', 3: 'Harder' };

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const [ex, setEx] = useState<ExerciseItem | null | undefined>(undefined);
  const [pref, setPrefState] = useState<Pref | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadExercise(id), loadPrefs()])
      .then(([e, p]) => {
        setEx(e);
        setPrefState(p[id] ?? null);
      })
      .catch((e) => setError(e?.message ?? 'Could not load this exercise'));
  }, [id]);

  const change = async (next: Pref | null) => {
    if (!session) return;
    setSaving(true);
    setError(null);
    try {
      await setPref(session.user.id, id, next);
      setPrefState(next);
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: space.lg, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={styles.back} hitSlop={8}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>

        {ex === undefined && !error ? <ActivityIndicator color={colors.salmonDeep} size="large" /> : null}
        {ex === null ? <AppText>That exercise could not be found.</AppText> : null}
        {ex ? (
          <>
            {demoFor(ex.name) ? (
              <DemoPair name={ex.name} style={{ marginBottom: space.lg }} />
            ) : (
              <ArtBanner seed={ex.name} height={180} style={{ alignItems: 'center', justifyContent: 'center', marginBottom: space.lg }}>
                <ExerciseArt name={ex.name} seed={ex.name + 'x'} category={ex.category} size={96} />
              </ArtBanner>
            )}
            <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
              {(CATEGORY_LABEL[ex.category] ?? ex.category).toUpperCase()}
            </AppText>
            <AppText variant="title" accessibilityRole="header">
              {ex.name}
            </AppText>
            <View style={styles.tags}>
              {ex.muscle_groups.map((m) => (
                <View key={m} style={styles.tag}>
                  <AppText variant="small" color={colors.salmonPressed} style={{ fontWeight: '600' }}>
                    {MUSCLE_LABEL[m] ?? m}
                  </AppText>
                </View>
              ))}
              <View style={[styles.tag, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}>
                <AppText variant="small">
                  {ex.equipment.length ? ex.equipment.map((q) => EQUIPMENT_LABEL[q] ?? q).join(', ') : 'Bodyweight'}
                </AppText>
              </View>
            </View>

            <View style={styles.actions}>
              <Button
                label={pref === 'favorite' ? '♥ Favourite' : '♡ Add to favourites'}
                variant={pref === 'favorite' ? 'primary' : 'secondary'}
                loading={saving}
                onPress={() => change(pref === 'favorite' ? null : 'favorite')}
                style={{ flex: 1 }}
              />
            </View>
            <Button
              label={pref === 'excluded' ? 'Excluded from my plans · undo' : 'Never give me this one'}
              variant="quiet"
              onPress={() => change(pref === 'excluded' ? null : 'excluded')}
              accessibilityHint="Future plans will pick a different exercise"
            />
            {error ? <AppText color={colors.danger}>{error}</AppText> : null}

            {ex.instructions.length ? (
              <Card style={{ marginTop: space.md }}>
                <AppText variant="heading" style={{ marginBottom: space.sm }}>
                  How to do it
                </AppText>
                {ex.instructions.map((step, i) => (
                  <View key={i} style={styles.step}>
                    <View style={styles.stepNum}>
                      <AppText variant="small" color={colors.white} style={{ fontWeight: '700' }}>
                        {i + 1}
                      </AppText>
                    </View>
                    <AppText style={{ flex: 1 }}>{step}</AppText>
                  </View>
                ))}
              </Card>
            ) : null}

            <AppText variant="heading" style={{ marginTop: space.md, marginBottom: space.sm }}>
              Versions
            </AppText>
            {ex.exercise_variations.map((v) => (
              <Card key={v.id} style={{ padding: space.md, marginBottom: space.sm }}>
                <AppText variant="bodyStrong">
                  {LEVEL_LABEL[v.level] ?? `Level ${v.level}`}
                  {VERSION_LABEL[v.kind] && VERSION_LABEL[v.kind] !== LEVEL_LABEL[v.level] ? ` · ${VERSION_LABEL[v.kind]}` : ''}
                </AppText>
                {v.cue ? (
                  <AppText variant="small" color={colors.inkSoft}>
                    {v.cue}
                  </AppText>
                ) : null}
              </Card>
            ))}
            {ex.is_floor ? (
              <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }}>
                Uses the floor. If you chose “no floor work”, your plans skip it automatically.
              </AppText>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm, marginBottom: space.lg },
  tag: { backgroundColor: colors.pinkSoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4 },
  actions: { flexDirection: 'row', gap: space.sm },
  step: { flexDirection: 'row', gap: space.md, marginBottom: space.sm },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.salmonDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
});
