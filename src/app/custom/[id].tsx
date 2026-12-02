import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExerciseArt } from '@/components/art';
import { AppText, Button, Chip, shadow, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { CATEGORY_LABEL, ExerciseItem, loadExercises, loadPrefs, MUSCLE_LABEL, Pref } from '@/lib/library';
import { VERSION_LABEL } from '@/lib/plan';
import { CustomRow, customToItems, deleteCustom, loadCustom, saveCustom } from '@/workout/api';
import { useStartWorkout } from '@/workout/useStart';
import { colors, radius, space } from '@/theme';

const REP_PRESETS = {
  reps: [
    { min: 5, max: 8, label: '5–8 · heavier' },
    { min: 8, max: 12, label: '8–12 · standard' },
    { min: 12, max: 15, label: '12–15 · lighter' },
  ],
  seconds: [
    { min: 20, max: 30, label: '20–30 sec' },
    { min: 30, max: 45, label: '30–45 sec' },
    { min: 45, max: 60, label: '45–60 sec' },
  ],
};
const RESTS = [0, 60, 90, 120];
const LEVEL_LABEL: Record<number, string> = { 1: 'Easier', 2: 'Standard', 3: 'Harder' };

export default function CustomEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const router = useRouter();
  const { session } = useAuth();
  const { start, starting, error: startError } = useStartWorkout();
  const [name, setName] = useState('');
  const [rows, setRows] = useState<CustomRow[]>([]);
  const [loaded, setLoaded] = useState(isNew);
  const [savedId, setSavedId] = useState<string | null>(isNew ? null : id);
  const [open, setOpen] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (isNew) return;
    loadCustom(id)
      .then((c) => {
        setName(c.name);
        setRows(c.rows);
        setLoaded(true);
      })
      .catch((e) => setMsg(e?.message ?? 'Could not load this workout'));
  }, [id, isNew]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/workout'));
  const patch = (i: number, p: Partial<CustomRow>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const c = [...r];
      [c[i], c[j]] = [c[j], c[i]];
      setOpen(j);
      return c;
    });

  const valid = name.trim().length > 0 && rows.length > 0;

  const save = async (): Promise<string | null> => {
    if (!session) return null;
    if (!name.trim()) {
      setMsg('Give your workout a name.');
      return null;
    }
    if (!rows.length) {
      setMsg('Add at least one exercise.');
      return null;
    }
    setBusy(true);
    setMsg(null);
    try {
      const wid = await saveCustom(session.user.id, savedId, name.trim(), rows);
      setSavedId(wid);
      setMsg('Saved.');
      return wid;
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const saveAndStart = async () => {
    const wid = await save();
    if (!wid) return;
    await start({ source: 'custom', title: name.trim(), items: await customToItems(rows) });
  };

  const remove = async () => {
    if (!savedId) return back();
    setBusy(true);
    try {
      await deleteCustom(savedId);
      back();
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not delete');
      setBusy(false);
    }
  };

  const add = (ex: ExerciseItem, variation: ExerciseItem['exercise_variations'][number]) => {
    const isHold = ex.measure === 'seconds';
    const work = ex.category === 'strength' || ex.category === 'balance';
    setRows((r) => [
      ...r,
      {
        variation_id: variation.id,
        exercise_id: ex.id,
        name: ex.name,
        kind: variation.kind,
        measure: isHold ? 'seconds' : 'reps',
        category: ex.category,
        sets: work ? 3 : 1,
        reps_min: isHold ? 30 : work ? 8 : 10,
        reps_max: isHold ? 45 : work ? 12 : 12,
        rest_seconds: work ? 90 : 0,
      },
    ]);
    setPicking(false);
    setOpen(rows.length);
  };

  if (!loaded) {
    return (
      <SafeAreaView style={[styles.screen, { justifyContent: 'center' }]}>
        {msg ? <AppText style={{ textAlign: 'center' }}>{msg}</AppText> : <ActivityIndicator color={colors.salmonDeep} size="large" />}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <AppText variant="heading" style={{ flex: 1 }} accessibilityRole="header">
          {isNew && !savedId ? 'New workout' : 'Edit workout'}
        </AppText>
        <Button label="Save" variant="secondary" onPress={save} loading={busy} disabled={!valid} style={{ minHeight: 44, paddingHorizontal: space.md }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Arms & shoulders" maxLength={60} />

        <AppText variant="heading" style={{ marginBottom: space.sm }}>
          Exercises
        </AppText>
        {rows.length === 0 ? (
          <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
            Add the exercises you want, in the order you’ll do them.
          </AppText>
        ) : null}
        {rows.map((r, i) => {
          const expanded = open === i;
          const presets = REP_PRESETS[r.measure];
          return (
            <View key={`${r.variation_id}-${i}`} style={[styles.rowCard, expanded && { borderColor: colors.salmonDeep }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`${i + 1}. ${r.name}, ${r.sets} sets of ${r.reps_min} to ${r.reps_max}. Tap to ${expanded ? 'close' : 'edit'}`}
                onPress={() => setOpen(expanded ? null : i)}
                style={styles.rowHead}
              >
                <ExerciseArt name={r.name} kind={r.kind} category={r.category} size={48} />
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">
                    {r.name}
                    {VERSION_LABEL[r.kind] ? ` · ${VERSION_LABEL[r.kind]}` : ''}
                  </AppText>
                  <AppText variant="small" color={colors.inkSoft}>
                    {r.sets} × {r.reps_min}–{r.reps_max} {r.measure === 'seconds' ? 'sec' : 'reps'} · rest {r.rest_seconds ? `${r.rest_seconds}s` : 'none'}
                  </AppText>
                </View>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.inkSoft} />
              </Pressable>
              {expanded ? (
                <View style={{ gap: space.sm, marginTop: space.sm }}>
                  <AppText variant="small" style={{ fontWeight: '600' }}>
                    Sets
                  </AppText>
                  <View style={styles.chips}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Chip key={n} compact label={String(n)} accessibilityLabel={`${n} set${n === 1 ? '' : 's'}`} selected={r.sets === n} onPress={() => patch(i, { sets: n })} />
                    ))}
                  </View>
                  <AppText variant="small" style={{ fontWeight: '600' }}>
                    {r.measure === 'seconds' ? 'Hold' : 'Reps'}
                  </AppText>
                  <View style={styles.chips}>
                    {presets.map((p) => (
                      <Chip key={p.label} label={p.label} selected={r.reps_min === p.min && r.reps_max === p.max} onPress={() => patch(i, { reps_min: p.min, reps_max: p.max })} />
                    ))}
                  </View>
                  <AppText variant="small" style={{ fontWeight: '600' }}>
                    Rest between sets
                  </AppText>
                  <View style={styles.chips}>
                    {RESTS.map((s) => (
                      <Chip key={s} label={s ? `${s}s` : 'None'} accessibilityLabel={s ? `${s} seconds rest` : 'No rest'} selected={r.rest_seconds === s} onPress={() => patch(i, { rest_seconds: s })} />
                    ))}
                  </View>
                  <View style={styles.rowTools}>
                    <SmallTool icon="arrow-up" label="Up" a11y="Move up" onPress={() => move(i, -1)} disabled={i === 0} />
                    <SmallTool icon="arrow-down" label="Down" a11y="Move down" onPress={() => move(i, 1)} disabled={i === rows.length - 1} />
                    <SmallTool
                      icon="trash-outline"
                      label="Remove"
                      onPress={() => {
                        setRows((x) => x.filter((_, k) => k !== i));
                        setOpen(null);
                      }}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
        <Button label="＋ Add exercise" variant="secondary" onPress={() => setPicking(true)} disabled={rows.length >= 40} />

        {msg || startError ? (
          <AppText color={msg === 'Saved.' ? colors.success : colors.danger} style={{ marginTop: space.md, textAlign: 'center' }} accessibilityLiveRegion="polite">
            {msg ?? startError}
          </AppText>
        ) : null}

        {savedId ? (
          confirmDelete ? (
            <View style={styles.confirm}>
              <AppText variant="bodyStrong">Delete “{name}”? This can’t be undone.</AppText>
              <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
                <Button label="Keep it" variant="secondary" onPress={() => setConfirmDelete(false)} style={{ flex: 1 }} />
                <Button label="Delete" onPress={remove} loading={busy} style={{ flex: 1, backgroundColor: colors.danger }} />
              </View>
            </View>
          ) : (
            <Button label="Delete this workout" variant="quiet" onPress={() => setConfirmDelete(true)} style={{ marginTop: space.lg }} />
          )
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Save and start" onPress={saveAndStart} loading={starting} disabled={!valid || busy} style={{ ...shadow, minHeight: 50, width: '100%', maxWidth: 512 }} />
      </View>

      <ExercisePicker visible={picking} onClose={() => setPicking(false)} onPick={add} />
    </SafeAreaView>
  );
}

function SmallTool({ icon, label, a11y, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; a11y?: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.smallTool, pressed && { backgroundColor: colors.pinkSoft }, disabled && { opacity: 0.35 }]}
    >
      <Ionicons name={icon} size={18} color={colors.salmonDeep} />
      <AppText variant="small" style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

// ---------- Exercise picker ----------

const CATS = ['all', 'strength', 'warmup', 'mobility', 'stretch', 'balance', 'pelvic_floor'] as const;

function ExercisePicker({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (ex: ExerciseItem, v: ExerciseItem['exercise_variations'][number]) => void;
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
            {chosen ? chosen.name : 'Add exercise'}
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
  rowCard: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.border, padding: space.sm, marginBottom: space.sm },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rowTools: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  smallTool: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  confirm: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md, marginTop: space.lg, borderWidth: 1, borderColor: colors.border },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, paddingBottom: space.xl, alignItems: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.md, minHeight: 44, marginBottom: space.md },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.sm, paddingRight: space.md, marginBottom: space.sm, minHeight: 56 },
});
