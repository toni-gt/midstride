/** What the workout island shows. Plain values only: they cross into native code as JSON. */
export type IslandProps = {
  /** Workout title, e.g. "Full body B" */
  title: string;
  /** The exercise she is on */
  exercise: string;
  /** e.g. "Set 2 of 3 · Exercise 3 of 7" */
  detail: string;
  /** Sets done out of all sets, 0 to 1 */
  progress: number;
  /** When the workout started (ms since epoch) */
  startedAt: number;
  /** Rest countdown, when resting (ms since epoch) */
  restStartAt: number | null;
  restEndsAt: number | null;
  /** Resting right now (worked out by the app when it updates the island) */
  resting: boolean;
  /** Rest end as a local clock time, e.g. "3:41 PM" (Android shows this; it can't count down) */
  restUntil: string;
};
