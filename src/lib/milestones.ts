/**
 * Celebrates milestones the moment they happen, on the phone, with no waiting on the network.
 *
 * As the app opens, her milestone snapshot loads (`my_milestones`): the badge list, the badges she
 * already has, her finished-workout counts and her personal bests. From then on:
 *  - every set she logs is checked against her bests, and a new best is celebrated straight away;
 *  - tapping Finish works out which workout badges she has just earned and celebrates them at once.
 * The server still records everything when the workout reaches it (`finish_workout`); anything the
 * phone couldn't know about (for example a workout done on another phone) is celebrated then.
 */
import { supabase } from './supabase';

export type Celebration =
  | { kind: 'badge'; code: string; name: string; description: string | null }
  | { kind: 'pr'; exercise: string; pr: 'max_weight' | 'max_reps' | 'max_volume'; value: number; previous: number };

export interface MilestoneSnapshot {
  catalog: { code: string; name: string; description: string | null; icon: string | null }[];
  earned: string[];
  done: number;
  weekly_target: number;
  /** Finished workouts in this week and the 3 weeks before it (index 0 = this week). */
  weeks: number[];
  week_start: string;
  prs: { variation_id: string; kind: string; value: number; count: number }[];
  /** Her most recent finished workouts, newest first. */
  recent: RecentWorkout[];
}

export interface RecentWorkout {
  title: string;
  volume_kg: number;
  sets: number;
  reps: number;
  minutes: number;
}

export async function loadMilestones(): Promise<MilestoneSnapshot | null> {
  const { data, error } = await supabase.rpc('my_milestones');
  if (error) throw error;
  if (!data) return null;
  const d = data as MilestoneSnapshot;
  return {
    ...d,
    prs: (d.prs ?? []).map((p) => ({ ...p, value: Number(p.value) })),
    weeks: d.weeks ?? [0, 0, 0, 0],
    recent: (d.recent ?? []).map((r) => ({ ...r, volume_kg: Number(r.volume_kg), sets: Number(r.sets), reps: Number(r.reps), minutes: Number(r.minutes) })),
  };
}

// ---------- The live snapshot ----------

let snap: MilestoneSnapshot | null = null;
/** Bests by `${variation}:${kind}` with how many times she has set one. */
let bests = new Map<string, { value: number; count: number }>();

export function setMilestones(s: MilestoneSnapshot | null) {
  snap = s;
  bests = new Map((s?.prs ?? []).map((p) => [`${p.variation_id}:${p.kind}`, { value: p.value, count: p.count }]));
}

function badge(code: string): Celebration | null {
  if (!snap || snap.earned.includes(code)) return null;
  const b = snap.catalog.find((c) => c.code === code);
  if (!b) return null;
  snap.earned = [...snap.earned, code];
  return { kind: 'badge', code, name: b.name, description: b.description };
}

// ---------- Showing celebrations ----------

const listeners = new Set<(c: Celebration) => void>();

export function onCelebration(fn: (c: Celebration) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function celebrate(c: Celebration) {
  listeners.forEach((fn) => fn(c));
}

/** Badges the server awarded that the phone hadn't predicted: celebrate them now. */
export function celebrateFromServer(codes: string[]) {
  codes.forEach((code) => {
    const c = badge(code);
    if (c) celebrate(c);
  });
}

// ---------- During a workout ----------

/** Bests beaten during the current workout, for her summary. */
let sessionPRs: Extract<Celebration, { kind: 'pr' }>[] = [];
/** Badges already celebrated during the current workout, for her summary. */
let sessionBadges: Celebration[] = [];

/** The bests she beat and badges she earned this workout (and start fresh for the next one). */
export function takeSessionPRs() {
  const out = { prs: sessionPRs, badges: sessionBadges };
  sessionPRs = [];
  sessionBadges = [];
  return out;
}

/**
 * Called as she logs a work set. Matches how the server scores personal bests
 * (`finish_workout`): heaviest weight, most reps without weight, and biggest single set.
 * Returns the best she just beat, if any, after celebrating it.
 */
export function checkSet(variationId: string, exercise: string, reps: number, weightKg: number | null): Celebration | null {
  if (!snap || !reps) return null;
  const candidates: { kind: 'max_weight' | 'max_reps' | 'max_volume'; value: number }[] =
    weightKg != null && weightKg > 0
      ? [
          { kind: 'max_weight', value: weightKg },
          { kind: 'max_volume', value: weightKg * reps },
        ]
      : [{ kind: 'max_reps', value: reps }];

  let shown: Celebration | null = null;
  for (const c of candidates) {
    const key = `${variationId}:${c.kind}`;
    const prev = bests.get(key);
    if (prev && c.value > prev.value + 1e-9) {
      bests.set(key, { value: c.value, count: prev.count + 1 });
      // One celebration per set: the headline best (weight first, then reps, then the biggest set).
      if (!shown) {
        shown = { kind: 'pr', exercise, pr: c.kind, value: c.value, previous: prev.value };
        sessionPRs.push(shown);
        celebrate(shown);
        const first = badge('first_pr');
        if (first) {
          sessionBadges.push(first);
          celebrate(first);
        }
      }
    } else if (!prev) {
      // Her first time on this exercise sets the bar; it isn't a "new best" yet.
      bests.set(key, { value: c.value, count: 1 });
    }
  }
  return shown;
}

// ---------- Finishing ----------

/** Workout badges she earns by finishing this workout, celebrated straight away. */
export function finishBadges(): Celebration[] {
  if (!snap) return [];
  snap.done += 1;
  snap.weeks = [snap.weeks[0] + 1, ...snap.weeks.slice(1)];
  const out: Celebration[] = [];
  const add = (cond: boolean, code: string) => {
    if (!cond) return;
    const c = badge(code);
    if (c) out.push(c);
  };
  add(snap.done >= 1, 'first_workout');
  add(snap.done >= 10, 'ten_workouts');
  add(snap.done >= 50, 'fifty_workouts');
  add(snap.weeks[0] >= snap.weekly_target, 'week_target');
  add(snap.weeks.length === 4 && snap.weeks.every((n) => n >= snap!.weekly_target), 'four_weeks');
  out.forEach(celebrate);
  return out;
}

// ---------- Compared with last time ----------

/**
 * The workout she just finished next to her last one: the last time she did this same session
 * if she has, otherwise her last workout of any kind. Null on her very first workout.
 * Also remembers this workout as her latest, for the next comparison.
 */
export function compareWithLast(now: RecentWorkout): { last: RecentWorkout; same: boolean } | null {
  if (!snap) return null;
  const recent = snap.recent ?? [];
  const same = recent.find((r) => r.title === now.title);
  const last = same ?? recent[0] ?? null;
  snap.recent = [now, ...recent].slice(0, 20);
  return last ? { last, same: !!same } : null;
}
