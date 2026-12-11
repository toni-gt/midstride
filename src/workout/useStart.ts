import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAuth } from '@/lib/auth';
import type { Mood } from '@/lib/feelings';
import { loadProfile } from '@/lib/profile';
import { peek } from '@/lib/appData';
import { SessionItem, Source, startWorkoutLog, withInstructions } from './api';
import { useSession } from './session';

/** Starts any kind of workout and opens the guided player. */
export function useStartWorkout() {
  const router = useRouter();
  const { session: auth } = useAuth();
  const { session, begin } = useSession();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(
    async (opts: { source: Source; title: string; items: SessionItem[]; plannedWorkoutId?: string; moodBefore?: Mood | null }) => {
      if (!auth) return;
      if (session) {
        // One workout at a time: send her back to the one already running.
        router.push('/session/player');
        return;
      }
      if (!opts.items.length) {
        setError('This workout has no exercises yet.');
        return;
      }
      setStarting(true);
      setError(null);
      try {
        const loaded = peek('profile');
        const [items, profile] = await Promise.all([withInstructions(opts.items), loaded !== undefined ? loaded : loadProfile()]);
        const workoutId = await startWorkoutLog(auth.user.id, opts.source, opts.title, opts.plannedWorkoutId, opts.moodBefore ?? null);
        begin({
          workoutId,
          source: opts.source,
          title: opts.title,
          plannedWorkoutId: opts.plannedWorkoutId,
          units: profile?.units ?? 'imperial',
          startedAt: Date.now(),
          items,
          index: 0,
          logged: {},
          skipped: [],
        });
        router.replace('/session/player');
      } catch (e) {
        setError((e as { message?: string })?.message ?? 'Could not start the workout');
      } finally {
        setStarting(false);
      }
    },
    [auth, session, begin, router],
  );

  return { start, starting, error, active: session };
}
