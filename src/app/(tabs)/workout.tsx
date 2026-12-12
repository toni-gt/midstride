import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ExerciseArt } from '@/components/art';
import { demoFor, restPhoto } from '@/content/demos';
import { TabScreen } from '@/components/TabScreen';
import { AppText, Button, Card, shadow, Stat } from '@/components/ui';
import { MUSCLE_LABEL } from '@/lib/library';
import {
  formatDay,
  formatPrescription,
  formatWeight,
  loadPlanHome,
  loadSessionExercises,
  newExercisesWeek,
  phaseFor,
  PlanOverview,
  toIso,
  VERSION_LABEL,
  weekOf,
} from '@/lib/plan';
import type { ProfileSummary } from '@/lib/profile';
import type { PlannedExerciseRow } from '@/lib/types';
import { loadPlannedItems } from '@/workout/api';
import { programById } from '@/lib/programs';
import { CustomPanel, SinglePanel } from '@/workout/panels';
import { CommunityRow } from '@/components/CommunityRow';
import { SavePlanBanner } from '@/components/SavePlanBanner';
import type { SessionItem } from '@/workout/api';
import { useSession } from '@/workout/session';
import { fetchFresh, peek } from '@/lib/appData';
import { useStartWorkout } from '@/workout/useStart';
import { colors, radius, space } from '@/theme';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function WorkoutTab() {
  const router = useRouter();
  // Whatever the app already loaded shows at once; a fresh copy replaces it quietly.
  const [init] = useState(() => {
    const home = peek('planHome');
    return home ? derive(home, peek('profile') ?? null) : null;
  });
  const [overview, setOverview] = useState<PlanOverview | null | undefined>(init ? init.overview : undefined);
  const [profile, setProfile] = useState<ProfileSummary | null>(init?.profile ?? null);
  const [error, setError] = useState<string | null>(null);
  const [weekShift, setWeekShift] = useState(init?.weekShift ?? 0);
  const [selected, setSelected] = useState<string>(init?.selected ?? toIso(new Date()));
  const [exercises, setExercises] = useState<Record<string, PlannedExerciseRow[]>>(init?.exercises ?? {});
  const [refreshing, setRefreshing] = useState(false);
  const [mode, setMode] = useState<Mode>('plan');
  const [menuOpen, setMenuOpen] = useState(false);
  const { session: active } = useSession();
  const { start, starting, error: startError } = useStartWorkout();

  // The next session's exercises arrive with the plan, so Start doesn't wait for another request.
  const nextReady = useRef<{ id: string; items: SessionItem[] } | null>(init?.nextReady ?? null);

  const load = useCallback(async () => {
    try {
      // One request for the plan (missed sessions move forward first); her profile loads alongside.
      const [home, p] = await Promise.all([fetchFresh('planHome'), fetchFresh('profile')]);
      const d = derive(home, p);
      nextReady.current = d.nextReady;
      setError(null);
      setOverview(d.overview);
      setProfile(d.profile);
      setExercises((prev) => ({ ...prev, ...d.exercises }));
      if (d.selected) setSelected(d.selected);
      setWeekShift(d.weekShift);
      if (d.overview) prefetchAhead(d.overview, setExercises);
    } catch (e) {
      // Keep showing what's already here; only show the error when there's nothing to show.
      if (!peek('planHome')) setError((e as { message?: string })?.message ?? 'Could not load your plan');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const days = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + weekShift * 7);
    return weekOf(d);
  }, [weekShift]);

  const session = overview?.workouts.find((w) => w.scheduled_on === selected) ?? null;
  const list = session ? exercises[session.id] : undefined;

  const pickDay = async (iso: string) => {
    setSelected(iso);
    const w = overview?.workouts.find((x) => x.scheduled_on === iso);
    if (w && !exercises[w.id]) {
      try {
        const rows = await loadSessionExercises(w.id);
        setExercises((prev) => ({ ...prev, [w.id]: rows }));
      } catch (e) {
        setError((e as { message?: string })?.message ?? 'Could not load that session');
      }
    }
  };

  const todayIso = toIso(new Date());
  const phase = overview && session ? phaseFor(session.week, overview.plan.weeks) : null;
  const programName = overview?.plan.program_key ? (programById(overview.plan.program_key)?.name ?? null) : null;
  const strengthCount = list?.filter((e) => e.exercise_variations.exercises.category === 'strength').length ?? 0;
  const totalSets = list?.reduce((n, e) => n + e.sets, 0) ?? 0;
  const canStart = mode === 'plan' && !active && !!session && session.status === 'scheduled' && session.id === overview?.next?.id;

  const startPlan = async () => {
    if (!session) return;
    // No check-in before the workout: Start goes straight in.
    const ready = nextReady.current?.id === session.id ? nextReady.current.items : null;
    const items = ready?.length ? ready : await loadPlannedItems(session.id);
    start({ source: 'plan', title: session.title, items, plannedWorkoutId: session.id });
  };

  return (
    <TabScreen
      title={MODES.find((m) => m.value === mode)?.label ?? 'My Plan'}
      titleNode={<ModeTitle mode={mode} open={menuOpen} onPress={() => setMenuOpen((o) => !o)} />}
      subtitle={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      titleRight={
        overview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Plan overview"
            onPress={() => router.push('/plan-overview')}
            style={({ pressed }) => [styles.roundBtn, pressed && { backgroundColor: colors.pinkSoft }]}
          >
            <Ionicons name="map-outline" size={22} color={colors.salmonDeep} />
          </Pressable>
        ) : null
      }
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
      floating={
        canStart ? (
          <View style={{ alignItems: 'center', width: '100%', maxWidth: 512 }}>
            {startError ? (
              <AppText variant="small" color={colors.danger} style={styles.notice}>
                {startError}
              </AppText>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={session?.scheduled_on === todayIso ? 'Start workout' : 'Start early'}
              accessibilityState={{ busy: starting, disabled: starting }}
              onPress={startPlan}
              disabled={starting}
              style={({ pressed }) => [styles.startBtn, shadow, pressed && { backgroundColor: colors.salmonPressed, transform: [{ scale: 0.98 }] }]}
            >
              {starting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <View style={styles.startIcon}>
                    <Ionicons name="play" size={18} color={colors.salmonDeep} />
                  </View>
                  <AppText style={styles.startText} color={colors.white}>
                    {session?.scheduled_on === todayIso ? 'START' : 'START EARLY'}
                  </AppText>
                </>
              )}
            </Pressable>
          </View>
        ) : null
      }
    >
      {/* The menu floats over the page instead of pushing it down. Tapping anywhere else closes it. */}
      {menuOpen ? (
        <View style={styles.menuAnchor}>
          <Pressable accessibilityLabel="Close menu" onPress={() => setMenuOpen(false)} style={styles.menuBackdrop} />
          <ModeMenu
            mode={mode}
            onChange={(m) => {
              setMode(m);
              setMenuOpen(false);
            }}
          />
        </View>
      ) : null}

      <SavePlanBanner />

      {/* Week strip */}
      <View style={[styles.week, shadow]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous week"
          onPress={() => setWeekShift((w) => w - 1)}
          style={styles.chev}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={20} color={colors.inkSoft} />
        </Pressable>
        {days.map((d, i) => {
          const iso = toIso(d);
          const w = overview?.workouts.find((x) => x.scheduled_on === iso);
          const on = iso === selected;
          const isToday = iso === todayIso;
          return (
            <Pressable
              key={iso}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${
                w ? (w.status === 'done' ? ', workout done' : ', workout planned') : ', rest day'
              }`}
              onPress={() => {
                setMode('plan');
                pickDay(iso);
              }}
              style={styles.day}
            >
              <AppText variant="small" color={colors.inkSoft} style={{ fontSize: 13 }}>
                {DAY_LETTERS[i]}
              </AppText>
              <View
                style={[
                  styles.dayNum,
                  isToday && { borderColor: colors.salmonDeep },
                  on && { backgroundColor: colors.salmonDeep, borderColor: colors.salmonDeep },
                ]}
              >
                <AppText variant="bodyStrong" color={on ? colors.white : colors.ink} style={{ fontSize: 16 }}>
                  {d.getDate()}
                </AppText>
              </View>
              {w ? (
                w.status === 'done' ? (
                  <Ionicons name="checkmark-circle" size={12} color={colors.success} />
                ) : (
                  <View style={[styles.dot, w.is_deload && { backgroundColor: colors.peach }]} />
                )
              ) : (
                <View style={[styles.dot, { backgroundColor: 'transparent' }]} />
              )}
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next week"
          onPress={() => setWeekShift((w) => w + 1)}
          style={styles.chev}
          hitSlop={8}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.inkSoft} />
        </Pressable>
      </View>


      {active ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Resume ${active.title}`}
          onPress={() => router.push('/session/player')}
          style={[styles.resume, shadow]}
        >
          <View style={styles.resumeIcon}>
            <Ionicons name="play" size={20} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong" color={colors.white}>
              Workout in progress
            </AppText>
            <AppText variant="small" color={colors.white}>
              {active.title} · tap to resume
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.white} />
        </Pressable>
      ) : null}

      {mode === 'single' ? <SinglePanel units={profile?.units ?? 'imperial'} /> : null}
      {mode === 'custom' ? <CustomPanel /> : null}
      {mode === 'plan' ? (
      <>
      {overview ? (
        <View style={{ marginBottom: space.lg }}>
          <CommunityRow />
        </View>
      ) : null}

      {error ? (
        <Card tone="pink">
          <AppText>{error}</AppText>
          <Button label="Try again" variant="secondary" onPress={load} style={{ marginTop: space.md }} />
        </Card>
      ) : overview === undefined ? (
        <ActivityIndicator color={colors.salmonDeep} size="large" style={{ marginTop: space.xl }} />
      ) : overview === null ? (
        <Card>
          <AppText variant="heading">No plan yet</AppText>
          <AppText color={colors.inkSoft} style={{ marginVertical: space.sm }}>
            Pick a ready-made plan in Programs, or build one from your answers.
          </AppText>
          <Button label="Build my plan" onPress={() => router.push('/building')} />
        </Card>
      ) : session ? (
        <>
          <AppText variant="small" color={colors.salmonDeep} style={styles.phase}>
            {programName ? `${programName.toUpperCase()} · ` : ''}WEEK {session.week} OF {overview.plan.weeks} · {phase?.name.toUpperCase()}
          </AppText>
          {newExercisesWeek(session.week, overview.plan.weeks) ? (
            <View style={styles.freshChip}>
              <Ionicons name="sparkles-outline" size={14} color={colors.salmonDeep} />
              <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '800' }}>
                New exercises this week
              </AppText>
            </View>
          ) : null}
          <AppText variant="title">{session.title}</AppText>
          <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
            {selected === todayIso ? 'Today' : formatDay(session.scheduled_on)}
            {session.is_deload ? ' · lighter recovery week' : ''}
            {session.status === 'done' ? ' · done' : ''}
          </AppText>

          <View style={[styles.stats, shadow]}>
            <Stat value={list ? String(list.length) : '–'} label="exercises" />
            <View style={styles.divider} />
            <Stat value={`${overview.plan.minutes}`} label="minutes" />
            <View style={styles.divider} />
            <Stat value={list ? String(totalSets) : '–'} label="sets" />
          </View>

          {!list ? (
            <ActivityIndicator color={colors.salmonDeep} />
          ) : (
            list.map((e) => {
              const v = e.exercise_variations;
              const version = VERSION_LABEL[v.kind];
              const weight = v.uses_load === false ? null : formatWeight(e.target_weight_kg, profile?.units ?? 'imperial');
              return (
                <Pressable
                  key={e.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${v.exercises.name}, ${formatPrescription(e)}${weight ? `, ${weight}` : ''}`}
                  onPress={() => v.exercises.id && router.push({ pathname: '/exercise/[id]', params: { id: v.exercises.id } })}
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pinkSoft }]}
                >
                  <ExerciseArt name={v.exercises.name} kind={v.kind} category={v.exercises.category} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong">
                      {v.exercises.name}
                      {version ? ` · ${version}` : ''}
                    </AppText>
                    <AppText variant="small" color={colors.inkSoft}>
                      {formatPrescription(e)}
                      {weight ? ` · ${weight}` : ''}
                    </AppText>
                    <View style={styles.tags}>
                      {(v.exercises.muscle_groups ?? []).slice(0, 2).map((m) => (
                        <View key={m} style={styles.tag}>
                          <AppText style={{ fontSize: 12, lineHeight: 16 }} color={colors.salmonPressed}>
                            {MUSCLE_LABEL[m] ?? m}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
                </Pressable>
              );
            })
          )}
          {strengthCount > 0 && session.status === 'scheduled' && !canStart ? (
            <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm, textAlign: 'center' }}>
              Your next session is {overview.next ? formatDay(overview.next.scheduled_on) : 'coming up'}.
            </AppText>
          ) : null}
        </>
      ) : (
        <View style={styles.rest}>
          <View style={styles.restPhoto}>
            <Image
              source={{ uri: restPhoto() }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition="top"
              transition={200}
              accessibilityIgnoresInvertColors
              accessible={false}
            />
            <LinearGradient colors={['transparent', 'rgba(28,18,16,0.95)']} style={styles.restFade} pointerEvents="none" />
          </View>
          <AppText style={styles.restTitle} accessibilityRole="header">
            Rest day
          </AppText>
          <AppText color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.xs, maxWidth: 340 }}>
            Rest is when muscle rebuilds. Take 5 to 10 minutes to breathe, stretch gently or go for an easy walk.
          </AppText>
          <View style={styles.restIdeas}>
            {[
              { icon: 'leaf-outline' as const, label: 'Stretch' },
              { icon: 'walk-outline' as const, label: 'Easy walk' },
              { icon: 'water-outline' as const, label: 'Hydrate' },
            ].map((t) => (
              <View key={t.label} style={styles.restIdea}>
                <Ionicons name={t.icon} size={18} color={colors.salmonDeep} />
                <AppText variant="small" style={{ fontWeight: '600' }}>
                  {t.label}
                </AppText>
              </View>
            ))}
          </View>
          {overview.next ? (
            <Button
              label={overview.next.scheduled_on === todayIso ? 'Back to today’s session' : `Next session · ${formatDay(overview.next.scheduled_on)}`}
              variant="secondary"
              onPress={() => pickDay(overview.next!.scheduled_on)}
              style={{ marginTop: space.lg, alignSelf: 'stretch' }}
            />
          ) : null}
        </View>
      )}
      </>
      ) : null}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  freshChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.pinkSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 6,
  },
  rest: { alignItems: 'center', marginTop: space.sm },
  restPhoto: { width: '100%', aspectRatio: 1, maxHeight: 340, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.pinkSoft },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 60,
    paddingLeft: space.sm,
    paddingRight: space.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.salmonDeep,
  },
  startIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  startText: { fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: 1 },
  restFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 },
  restTitle: { fontSize: 28, lineHeight: 34, fontWeight: '800', fontStyle: 'italic', color: colors.salmonDeep, marginTop: -space.lg },
  restIdeas: { flexDirection: 'row', gap: space.sm, marginTop: space.md, flexWrap: 'wrap', justifyContent: 'center' },
  restIdea: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 },
  roundBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTitle: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6 },
  modeMenu: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' },
  // Zero-height anchor: whatever is inside floats on top of the cards below it.
  menuAnchor: { height: 0, zIndex: 20, elevation: 20 },
  menuBackdrop: { position: 'absolute', top: -400, left: -100, right: -100, height: 4000 },
  modeItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg, paddingVertical: space.sm },
  week: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingVertical: space.sm,
    marginBottom: space.lg,
  },
  chev: { width: 28, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  day: { flex: 1, alignItems: 'center', gap: 4, minHeight: 72 },
  dayNum: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.salmon },
  phase: { fontWeight: '700', letterSpacing: 0.6 },
  stats: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingVertical: space.md,
    marginBottom: space.lg,
  },
  divider: { width: 1, backgroundColor: colors.border },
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
  tags: { flexDirection: 'row', gap: 6, marginTop: 2 },
  tag: { backgroundColor: colors.pinkSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.salmonDeep, borderRadius: radius.xl, padding: space.md, marginBottom: space.md },
  resumeIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  notice: { textAlign: 'center', marginBottom: space.sm, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.sm },
});

type Mode = 'plan' | 'single' | 'custom';
const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'plan', label: 'My Plan', hint: 'Your program, day by day' },
  { value: 'single', label: 'Single workout', hint: 'One session built for today' },
  { value: 'custom', label: 'Custom', hint: 'Pick your own exercises' },
];

/** The screen title doubles as the switch between her plan, a one-off workout and a custom one. */
function ModeTitle({ mode, open, onPress }: { mode: Mode; open: boolean; onPress: () => void }) {
  const current = MODES.find((m) => m.value === mode) ?? MODES[0];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${current.label}. Change workout type`}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={styles.modeTitle}
      hitSlop={6}
    >
      <AppText variant="display" accessibilityRole="header">
        {current.label}
      </AppText>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={26} color={colors.salmonDeep} style={{ marginTop: 4 }} />
    </Pressable>
  );
}

function ModeMenu({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <View style={[styles.modeMenu, shadow]}>
      {MODES.map((m, i) => (
        <Pressable
          key={m.value}
          accessibilityRole="button"
          accessibilityState={{ selected: m.value === mode }}
          onPress={() => onChange(m.value)}
          style={({ pressed }) => [
            styles.modeItem,
            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
            pressed && { backgroundColor: colors.pinkSoft },
          ]}
        >
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">{m.label}</AppText>
            <AppText variant="small" color={colors.inkSoft}>
              {m.hint}
            </AppText>
          </View>
          {m.value === mode ? <Ionicons name="checkmark" size={20} color={colors.salmonDeep} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

// ---------- Loaded data → screen ----------

type Home = Awaited<ReturnType<typeof loadPlanHome>>;

/** Turns her loaded plan into what the screen shows: today if she trains today, else her next session. */
function derive(home: Home, p: ProfileSummary | null) {
  const o = home.overview;
  const today = toIso(new Date());
  const todays = o?.workouts.find((w) => w.scheduled_on === today);
  let selected: string | null = todays ? today : null;
  let weekShift = 0;
  if (!todays && o?.next) {
    selected = o.next.scheduled_on;
    const [y, m, d] = o.next.scheduled_on.split('-').map(Number);
    const diff = weekOf(new Date(y, m - 1, d))[0].getTime() - weekOf(new Date())[0].getTime();
    weekShift = Math.max(0, Math.round(diff / (7 * 86400000)));
  }
  return {
    overview: o,
    profile: p,
    exercises: o?.next ? { [o.next.id]: o.nextExercises } : ({} as Record<string, PlannedExerciseRow[]>),
    nextReady: o?.next ? { id: o.next.id, items: home.nextItems } : null,
    selected,
    weekShift,
  };
}

/**
 * In the background: the exercises for her sessions over the next two weeks (so tapping a day
 * is instant) and their photos (so they're on the phone before she starts any of them).
 */
function prefetchAhead(o: PlanOverview, setExercises: (fn: (prev: Record<string, PlannedExerciseRow[]>) => Record<string, PlannedExerciseRow[]>) => void) {
  const urls = o.nextExercises.flatMap((r) => {
    const d = demoFor(r.exercise_variations.exercises.name, r.exercise_variations.kind);
    return d ? [d.thumb, d.start, d.end] : [];
  });
  if (urls.length) Image.prefetch(urls, 'memory-disk').catch(() => {});

  const today = toIso(new Date());
  const horizon = toIso(new Date(Date.now() + 14 * 86400000));
  const upcoming = o.workouts.filter((w) => w.scheduled_on >= today && w.scheduled_on <= horizon && w.id !== o.next?.id);
  (async () => {
    for (const w of upcoming) {
      try {
        const rows = await loadSessionExercises(w.id);
        setExercises((prev) => (prev[w.id] ? prev : { ...prev, [w.id]: rows }));
        const photos = rows.flatMap((r) => {
          const d = demoFor(r.exercise_variations.exercises.name, r.exercise_variations.kind);
          return d ? [d.start, d.end] : [];
        });
        if (photos.length) Image.prefetch(photos, 'memory-disk').catch(() => {});
      } catch {
        return; // no signal: tapping the day will load it
      }
    }
  })();
}
