import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ExerciseArt } from '@/components/art';
import { BodyMap } from '@/components/BodyMap';
import { TabScreen } from '@/components/TabScreen';
import { ProgramsPanel } from '@/components/ProgramsPanel';
import { AppText, Button, Chip, Segmented } from '@/components/ui';
import { CATEGORY_LABEL, ExerciseItem, loadExercises, loadPrefs, MUSCLE_LABEL, Pref } from '@/lib/library';
import { colors, radius, space } from '@/theme';

const CATEGORIES = ['all', 'strength', 'warmup', 'mobility', 'stretch', 'balance', 'pelvic_floor'] as const;

export default function ExercisesTab() {
  const router = useRouter();
  const [items, setItems] = useState<ExerciseItem[] | null>(null);
  const [prefs, setPrefs] = useState<Record<string, Pref>>({});
  const [error, setError] = useState<string | null>(null);
  const [muscle, setMuscle] = useState<string | null>(null);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('all');
  const [query, setQuery] = useState('');
  const [favsOnly, setFavsOnly] = useState(false);
  const { view } = useLocalSearchParams<{ view?: string }>();
  const [tab, setTab] = useState<'exercises' | 'programs'>(view === 'programs' ? 'programs' : 'exercises');

  const load = useCallback(() => {
    Promise.all([loadExercises(), loadPrefs()])
      .then(([e, p]) => {
        setError(null);
        setItems(e);
        setPrefs(p);
      })
      .catch((e) => setError(e?.message ?? 'Could not load exercises'));
  }, []);

  // Reload on focus so favourites changed on the detail screen show here.
  useFocusEffect(load);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter(
      (e) =>
        (!muscle || e.muscle_groups.includes(muscle)) &&
        (category === 'all' || e.category === category) &&
        (!favsOnly || prefs[e.id] === 'favorite') &&
        (!q || e.name.toLowerCase().includes(q)),
    );
  }, [items, muscle, category, query, favsOnly, prefs]);

  return (
    <TabScreen title="Exercises" subtitle={tab === 'programs' ? 'Ready-made plans, tailored to you' : 'Tap a muscle to filter'}>
      <Segmented
        options={[
          { value: 'exercises', label: 'Exercises' },
          { value: 'programs', label: 'Programs' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ height: space.md }} />
      {tab === 'programs' ? (
        <ProgramsPanel />
      ) : (
        <>
      <BodyMap selected={muscle} onSelect={setMuscle} />

      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search exercises"
          placeholderTextColor={colors.inkSoft}
          accessibilityLabel="Search exercises"
          style={[styles.searchInput, { outlineStyle: 'none' } as object]}
        />
      </View>

      <View style={styles.chips}>
        <Chip label="♥ Favourites" selected={favsOnly} onPress={() => setFavsOnly((f) => !f)} />
        {CATEGORIES.map((c) => (
          <Chip key={c} label={c === 'all' ? 'All' : CATEGORY_LABEL[c]} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>

      <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.sm }}>
        {items ? `${shown.length} exercise${shown.length === 1 ? '' : 's'}${muscle ? ` for ${MUSCLE_LABEL[muscle].toLowerCase()}` : ''}` : ''}
      </AppText>

      {error ? (
        <>
          <AppText color={colors.danger}>{error}</AppText>
          <Button label="Try again" variant="secondary" onPress={load} style={{ marginTop: space.sm }} />
        </>
      ) : !items ? (
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      ) : (
        shown.map((e) => (
          <Pressable
            key={e.id}
            accessibilityRole="button"
            accessibilityLabel={`${e.name}${prefs[e.id] === 'favorite' ? ', favourite' : ''}${prefs[e.id] === 'excluded' ? ', excluded' : ''}`}
            onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.id } })}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pinkSoft }, prefs[e.id] === 'excluded' && { opacity: 0.6 }]}
          >
            <ExerciseArt name={e.name} category={e.category} size={56} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{e.name}</AppText>
              <AppText variant="small" color={colors.inkSoft}>
                {e.muscle_groups.map((m) => MUSCLE_LABEL[m] ?? m).join(' · ')}
              </AppText>
            </View>
            {prefs[e.id] === 'favorite' ? <Ionicons name="heart" size={18} color={colors.salmonDeep} /> : null}
            {prefs[e.id] === 'excluded' ? <Ionicons name="remove-circle-outline" size={18} color={colors.inkSoft} /> : null}
            <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
          </Pressable>
        ))
      )}
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    minHeight: 52,
    marginTop: space.lg,
    marginBottom: space.md,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.ink, minHeight: 44 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.sm,
    paddingRight: space.md,
    marginBottom: space.sm,
  },
});
