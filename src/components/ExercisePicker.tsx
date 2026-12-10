import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExerciseArt } from '@/components/art';
import { AppText, Chip, shadow } from '@/components/ui';
import { CATEGORY_LABEL, ExerciseItem, loadExercises, loadPrefs, MUSCLE_LABEL, Pref } from '@/lib/library';
import { VERSION_LABEL } from '@/lib/plan';
import { colors, radius, space } from '@/theme';

const LEVEL_LABEL: Record<number, string> = { 1: 'Easier', 2: 'Standard', 3: 'Harder' };

// ---------- Exercise picker ----------

const CATS = ['all', 'strength', 'warmup', 'mobility', 'stretch', 'balance', 'pelvic_floor'] as const;

/** Full-screen list of every exercise: search, filter by kind, then pick a version. */
export function ExercisePicker({
  visible,
  onClose,
  onPick,
  title = 'Add exercise',
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (ex: ExerciseItem, v: ExerciseItem['exercise_variations'][number]) => void;
  title?: string;
}) {
  const [items, setItems] = useState<ExerciseItem[] | null>(null);
  const [prefs, setPrefs] = useState<Record<string, Pref>>({});
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<(typeof CATS)[number]>('all');
  const [chosen, setChosen] = useState<ExerciseItem | null>(null);

  useEffect(() => {
    if (!visible || items) return;
    Promise.all([loadExercises(), loadPrefs()]).then(([e, p]) => {
      setItems(e);
      setPrefs(p);
    });
  }, [visible, items]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (items ?? [])
      .filter((e) => (cat === 'all' || e.category === cat) && (!s || e.name.toLowerCase().includes(s) || e.muscle_groups.some((m) => m.includes(s))))
      .sort((a, b) => Number(prefs[b.id] === 'favorite') - Number(prefs[a.id] === 'favorite'));
  }, [items, q, cat, prefs]);

  const close = () => {
    setChosen(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={chosen ? 'Back to list' : 'Close'} onPress={() => (chosen ? setChosen(null) : close())} style={styles.iconBtn} hitSlop={8}>
            <Ionicons name={chosen ? 'chevron-back' : 'close'} size={24} color={colors.ink} />
          </Pressable>
          <AppText variant="heading" style={{ flex: 1 }}>
            {chosen ? chosen.name : title}
          </AppText>
        </View>
        {chosen ? (
          <ScrollView contentContainerStyle={styles.content}>
            <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
              Choose a version. You can swap it during the workout too.
            </AppText>
            {chosen.exercise_variations
              .slice()
              .sort((a, b) => a.level - b.level)
              .map((v) => (
                <Pressable key={v.id} accessibilityRole="button" onPress={() => { onPick(chosen, v); setChosen(null); }} style={[styles.pickRow, shadow]}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">
                      {LEVEL_LABEL[v.level] ?? `Level ${v.level}`}
                      {VERSION_LABEL[v.kind] && VERSION_LABEL[v.kind] !== LEVEL_LABEL[v.level] ? ` · ${VERSION_LABEL[v.kind]}` : ''}
                    </AppText>
                    {v.cue ? (
                      <AppText variant="small" color={colors.inkSoft}>
                        {v.cue}
                      </AppText>
                    ) : null}
                  </View>
                  <Ionicons name="add-circle" size={28} color={colors.salmonDeep} />
                </Pressable>
              ))}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.search}>
              <Ionicons name="search" size={20} color={colors.inkSoft} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Search by name or muscle"
                placeholderTextColor={colors.inkSoft}
                accessibilityLabel="Search exercises"
                style={[{ flex: 1, fontSize: 16, color: colors.ink, minHeight: 44 }, { outlineStyle: 'none' } as object]}
              />
            </View>
            <View style={[styles.chips, { marginBottom: space.md }]}>
              {CATS.map((c) => (
                <Chip key={c} label={c === 'all' ? 'All' : CATEGORY_LABEL[c]} selected={cat === c} onPress={() => setCat(c)} />
              ))}
            </View>
            {!items ? (
              <ActivityIndicator color={colors.salmonDeep} />
            ) : (
              shown.map((e) => (
                <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${e.name}${prefs[e.id] === 'excluded' ? ', excluded from your plans' : ''}`} onPress={() => setChosen(e)} style={styles.pickRow}>
                  <ExerciseArt name={e.name} category={e.category} size={48} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{e.name}</AppText>
                    <AppText variant="small" color={colors.inkSoft}>
                      {e.muscle_groups.map((m) => MUSCLE_LABEL[m] ?? m).join(' · ')}
                    </AppText>
                  </View>
                  {prefs[e.id] === 'favorite' ? <Ionicons name="heart" size={18} color={colors.salmonDeep} /> : null}
                  <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
                </Pressable>
              ))
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.blush },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.lg, paddingBottom: space.sm, maxWidth: 560, width: '100%', alignSelf: 'center' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.lg, paddingBottom: 140, maxWidth: 560, width: '100%', alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.md, minHeight: 44, marginBottom: space.md },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.sm, paddingRight: space.md, marginBottom: space.sm, minHeight: 56 },
});
