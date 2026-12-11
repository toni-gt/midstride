/**
 * Her data, loaded once when the app opens and kept in memory while it runs.
 *
 * Screens show what's here straight away and refresh it quietly in the background, so moving
 * between tabs never waits on the network. Nothing here is written to the phone: every time the
 * app opens, everything is loaded fresh from her account (that is the "couple of seconds" at open).
 */
import { loadExercises, loadPrefs } from './library';
import { loadPlanHome } from './plan';
import { loadProfile } from './profile';
import { myCircles } from './engagement';
import { loadMilestones, setMilestones } from './milestones';
import { pendingCount } from './outbox';
import { supabase } from './supabase';

const loaders = {
  planHome: loadPlanHome,
  profile: loadProfile,
  exercises: loadExercises,
  exercisePrefs: loadPrefs,
  circles: myCircles,
  milestones: loadMilestones,
};

export type AppDataKey = keyof typeof loaders;
type Value<K extends AppDataKey> = Awaited<ReturnType<(typeof loaders)[K]>>;

const mem = new Map<AppDataKey, unknown>();
const inflight = new Map<AppDataKey, Promise<unknown>>();
let owner: string | null = null;

/** What's already loaded for this key, if anything. */
export function peek<K extends AppDataKey>(key: K): Value<K> | undefined {
  return mem.get(key) as Value<K> | undefined;
}

/** Load fresh from her account (sharing a load that's already under way) and keep the result. */
export function fetchFresh<K extends AppDataKey>(key: K): Promise<Value<K>> {
  const running = inflight.get(key);
  if (running) return running as Promise<Value<K>>;
  // Her badge progress counts the workouts on this phone that haven't reached the server yet,
  // so it isn't replaced by an older server copy while they're on their way.
  if (key === 'milestones' && mem.has(key) && pendingCount() > 0) return Promise.resolve(mem.get(key) as Value<K>);
  const startedFor = owner;
  const p = (loaders[key] as () => Promise<Value<K>>)()
    .then((v) => {
      if (owner === startedFor) {
        mem.set(key, v);
        if (key === 'milestones') setMilestones(v as Awaited<ReturnType<typeof loadMilestones>>);
      }
      return v;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Forget a key so the next screen loads it fresh (after she changes it somewhere else). */
export function invalidate(key: AppDataKey) {
  mem.delete(key);
}

/** Start loading everything the tabs show, all at once. Called as the app opens. */
export function preloadAll() {
  (Object.keys(loaders) as AppDataKey[]).forEach((k) => {
    fetchFresh(k).catch(() => {});
  });
}

function reset(userId: string | null) {
  if (userId === owner) return;
  owner = userId;
  mem.clear();
  inflight.clear();
  setMilestones(null);
}

// Another member on this phone never sees the previous one's data.
supabase.auth.getSession().then(({ data }) => reset(data.session?.user.id ?? null));
supabase.auth.onAuthStateChange((_e, session) => reset(session?.user.id ?? null));
