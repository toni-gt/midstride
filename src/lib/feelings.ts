// Feelings: how she wants to feel (her goal), and how she feels before and after each workout.
// Messages and reminders are chosen from these, so the app talks about the feeling she is after
// and shows her, from her own workouts, that training changes how she feels.
// Tone rules: always on her side, never guilt, nothing about her body or weight (notifications
// show on the lock screen).

export type FeelingGoal = 'confident' | 'strong' | 'calm' | 'energized' | 'proud' | 'clothes';
export type Mood = 'drained' | 'stressed' | 'low' | 'okay' | 'good' | 'calm' | 'energized' | 'proud';

export const FEELING_GOALS: { value: FeelingGoal; label: string; description: string }[] = [
  { value: 'confident', label: 'Confident in my body', description: 'Walk into any room feeling good' },
  { value: 'strong', label: 'Strong and capable', description: 'Carry, lift and climb with ease' },
  { value: 'calm', label: 'Calm, less stressed', description: 'Time that is just for me' },
  { value: 'energized', label: 'Full of energy', description: 'Less tired, more get-up-and-go' },
  { value: 'proud', label: 'Proud of myself', description: 'Keep the promises I make to me' },
  { value: 'clothes', label: 'At home in my clothes', description: 'Comfortable in what I wear' },
];

/** Asked before a workout. */
export const MOODS_BEFORE: { value: Mood; label: string; icon: string }[] = [
  { value: 'drained', label: 'Drained', icon: 'battery-dead-outline' },
  { value: 'stressed', label: 'Stressed', icon: 'thunderstorm-outline' },
  { value: 'low', label: 'Low', icon: 'cloud-outline' },
  { value: 'okay', label: 'Okay', icon: 'partly-sunny-outline' },
  { value: 'good', label: 'Good', icon: 'sunny-outline' },
];

/** Asked after a workout. "Still tired" is stored as drained, so before and after compare. */
export const MOODS_AFTER: { value: Mood; label: string; icon: string }[] = [
  { value: 'drained', label: 'Still tired', icon: 'battery-half-outline' },
  { value: 'okay', label: 'Okay', icon: 'partly-sunny-outline' },
  { value: 'calm', label: 'Calm', icon: 'leaf-outline' },
  { value: 'energized', label: 'Energized', icon: 'flash-outline' },
  { value: 'proud', label: 'Proud', icon: 'ribbon-outline' },
];

const VALENCE: Record<Mood, number> = { drained: -1, stressed: -1, low: -1, okay: 0, good: 1, calm: 1, energized: 1, proud: 1 };

/** How she'd describe it in a sentence: "feeling stressed". */
const MOOD_WORDS: Record<Mood, string> = {
  drained: 'drained',
  stressed: 'stressed',
  low: 'low',
  okay: 'okay',
  good: 'good',
  calm: 'calm',
  energized: 'energized',
  proud: 'proud',
};

export const isLowMood = (m: Mood | null | undefined) => !!m && VALENCE[m] < 0;

export interface MoodLog {
  mood_before: Mood | null;
  mood_after: Mood | null;
  finished_at: string | null;
}

export interface MoodStats {
  /** Workouts with both a before and an after answer. */
  rated: number;
  /** Of those, how many left her feeling better than she started. */
  better: number;
  /** Workouts she started feeling low, drained or stressed, and of those how many ended better. */
  lowStarts: number;
  lowBetter: number;
  /** The most recent workout that turned a low start into a good finish. */
  lastLift: { before: Mood; after: Mood } | null;
  /** Most common feeling after a workout. */
  topAfter: Mood | null;
}

/** Sums up her before/after answers (newest first or any order). */
export function moodStats(logs: MoodLog[]): MoodStats {
  const rated = logs.filter((l) => l.mood_before && l.mood_after);
  const better = rated.filter((l) => VALENCE[l.mood_after!] > VALENCE[l.mood_before!]);
  const lows = rated.filter((l) => isLowMood(l.mood_before));
  const lowBetter = lows.filter((l) => VALENCE[l.mood_after!] > VALENCE[l.mood_before!]);
  const newest = [...lowBetter].sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))[0];
  const counts = new Map<Mood, number>();
  for (const l of logs) if (l.mood_after && VALENCE[l.mood_after] > 0) counts.set(l.mood_after, (counts.get(l.mood_after) ?? 0) + 1);
  const topAfter = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    rated: rated.length,
    better: better.length,
    lowStarts: lows.length,
    lowBetter: lowBetter.length,
    lastLift: newest ? { before: newest.mood_before!, after: newest.mood_after! } : null,
    topAfter,
  };
}

/** One line of proof from her own workouts, or null until there is some. */
export function proofLine(s: MoodStats): string | null {
  if (s.lowStarts >= 3 && s.lowBetter >= 2) return `${s.lowBetter} of your last ${s.lowStarts} tough-day workouts left you feeling better.`;
  if (s.lastLift) return `Last time you trained feeling ${MOOD_WORDS[s.lastLift.before]}, you finished feeling ${MOOD_WORDS[s.lastLift.after]}.`;
  if (s.rated >= 3 && s.better >= 2) return `${s.better} of your last ${s.rated} workouts left you feeling better than when you started.`;
  return null;
}

// ---------- Messages ----------

/** Workout-day lines for each feeling goal. `t` is the session title. */
const WORKOUT_BY_GOAL: Record<FeelingGoal, ((t: string) => string)[]> = {
  confident: [
    (t) => `You said you want to feel confident. ${t} today is a step closer.`,
    (t) => `Confidence is built one session at a time. ${t} is ready when you are.`,
    () => `Every workout you finish is proof you can count on yourself. Today’s is ready.`,
    (t) => `${t} is waiting. Go show yourself what you can do.`,
    () => `Walk in like you belong there, because you do. Today’s workout is ready.`,
    (t) => `Confident women aren’t born, they’re trained. ${t} today.`,
  ],
  strong: [
    (t) => `Strong and capable is built rep by rep. ${t} is ready when you are.`,
    () => `A little stronger than last week. That’s the whole plan, and today’s workout is ready.`,
    (t) => `${t} today. Future you will carry the groceries in one trip.`,
    (t) => `${t} today. Every rep is a deposit in your strength bank.`,
    () => `Heavier than last time, or cleaner than last time. Both count. Your workout is ready.`,
    (t) => `Strong era, in session. ${t} is ready.`,
  ],
  calm: [
    (t) => `Give yourself some time that’s just yours. ${t} is ready.`,
    () => `Busy head? Moving is one of the fastest ways to quiet it. Today’s workout is ready.`,
    (t) => `${t} today. Breathe, lift, and let the rest wait a little.`,
    () => `Phone down, music up. Your workout is your quiet time today.`,
    (t) => `${t} today. Slow, steady and all yours.`,
    () => `Let the to-do list wait. Today’s workout is ready for you.`,
  ],
  energized: [
    () => `Low on energy? Moving is how you make more. Today’s workout is ready.`,
    (t) => `${t} today. Most people feel more awake after training, not less.`,
    () => `A short workout now can carry you through the rest of the day.`,
    (t) => `${t} today. Ten minutes in, you’ll be glad you started.`,
    () => `Your energy is waiting on the other side of today’s warm-up.`,
    () => `Get the blood moving, get the mood moving. Today’s workout is ready.`,
  ],
  proud: [
    () => `Imagine how proud you’ll feel tonight. Today’s workout is ready.`,
    (t) => `You made yourself a promise. ${t} is how you keep it today.`,
    () => `Showing up for yourself is something to be proud of. Your workout is ready.`,
    (t) => `${t} today. Tonight you get to say you did it.`,
    () => `Another workout, another reason to be proud of you.`,
    (t) => `Keep the promise. ${t} is ready.`,
  ],
  clothes: [
    () => `Feeling at home in your body starts with showing up for it. Today’s workout is ready.`,
    (t) => `${t} today. Stand taller, move easier, feel more like you.`,
    () => `Strong looks good on you, in anything you wear. Today’s workout is ready.`,
    (t) => `${t} today. Feel good in your body, in whatever you wear.`,
    () => `Your favourite outfit hits different when you feel strong. Today’s workout is ready.`,
    () => `Move for how you want to feel, not a size. Your workout is ready.`,
  ],
};

/** Rest-day lines for each feeling goal. */
const REST_BY_GOAL: Record<FeelingGoal, string[]> = {
  confident: [
    'Confidence grows from small promises kept. You’re keeping them.',
    'Notice one thing your body did well this week. That’s confidence in the making.',
    'Rest day. Confidence is built in the work and in the recovery.',
    'You don’t need permission to take up space. Take it today.',
    'Rest day. Write down one win from this week, however small.',
    'Confidence looks like keeping going. That’s exactly what you’re doing.',
  ],
  strong: [
    'Rest days are when muscle is rebuilt. You’re getting stronger right now.',
    'Strong isn’t a size. It’s what you can do, and that list is growing.',
    'Carry something heavy today and notice how it feels. That’s your training working.',
    'Rest day. Eat well and sleep well, that’s training too.',
    'Muscles grow on the couch, not just in the gym. Enjoy your rest.',
    'You’re stronger than you were a month ago. Let that sink in.',
  ],
  calm: [
    'Take three slow breaths before you check your phone today. Calm is a skill too.',
    'Rest day. A short walk outside counts as looking after your mind.',
    'You don’t have to earn rest. Enjoy today.',
    'Rest day. Put your feet up without feeling guilty about it.',
    'Slow mornings are allowed. Breathe and take your time today.',
    'A warm drink, a quiet minute, a deep breath. That’s self-care too.',
  ],
  energized: [
    'Water, daylight and a short walk: three easy energy boosts for a rest day.',
    'Rest well today so tomorrow’s workout gives you energy back.',
    'Feeling flat? Five minutes of gentle stretching can wake your body up.',
    'Get some sunshine today if you can. Your energy will thank you.',
    'Rest day. Go to bed a little earlier tonight and wake up brighter.',
    'A glass of water first thing is the easiest energy boost there is.',
  ],
  proud: [
    'Look at how many times you’ve shown up already. That’s yours to be proud of.',
    'Rest day. Being consistent, not perfect, is what you’re proud of.',
    'Every week you keep going is a week you can be proud of.',
    'Rest day. Take a second to be proud of how far you’ve come.',
    'Every rest day is part of the plan. You’re doing this right.',
    'You keep showing up for yourself. That is something.',
  ],
  clothes: [
    'Wear something today that makes you feel good. You deserve it now, not later.',
    'Rest day. Stand tall and roll your shoulders back. Notice how that feels.',
    'Comfort in your body is built a little at a time. You’re building it.',
    'Rest day. Put on something that makes you smile.',
    'Your body carried you through this week. Thank it today.',
    'Stand tall, shoulders back, chin up. You look strong.',
  ],
};

export interface MessageContext {
  goals: FeelingGoal[];
  name: string;
  proof: string | null;
  streakWeeks: number;
}

function pick<T>(list: T[], seed: number): T {
  return list[((seed % list.length) + list.length) % list.length];
}

const dayNumber = (d: Date) => Math.floor(d.getTime() / 86400000);

/** Workout-day lines that fit anyone, used when her goal lines have all been used recently. */
const WORKOUT_GENERAL: ((t: string, n: string) => string)[] = [
  (t, n) => `${n}${t} is ready. Even a short session counts.`,
  (t) => `${t} is on today’s plan. You’ve got this.`,
  () => `Today’s workout is ready. Start with the warm-up and see how you feel.`,
  (t, n) => `${n}your body is ready for ${t}. Let’s go.`,
  () => `One workout closer to your goal. It’s ready when you are.`,
  (t) => `${t} today. Show up, do what you can, and call it a win.`,
  () => `No perfect day needed. Just today’s workout, at your pace.`,
  (t) => `Your ${t} session is waiting. Press play and move.`,
  () => `You planned this for you. Today’s workout is ready.`,
  () => `Earn that glow. Today’s workout is ready.`,
];

/** Titles for workout-day reminders, so they don't read the same every time. */
export const WORKOUT_TITLES = [
  'Workout day 💪',
  'Your workout is ready ✨',
  'Time for you 💗',
  'Let’s move 🔥',
  'Today’s session is waiting 🌸',
  'Strong era check-in 💪',
  'Ready when you are 🌷',
  'Glow time ✨',
  'You vs. yesterday 💥',
  'Your plan for today 📅',
];

/** Titles for morning and rest-day messages. */
export const MORNING_TITLES = [
  'Good morning 🌸',
  'Rise and glow ☀️',
  'Morning, beautiful 🌷',
  'A little note for you 💌',
  'Today’s reminder 💗',
  'Hello, strong girl ✨',
  'Start soft today 🌿',
  'For your morning ☕',
  'Just for you 🌼',
  'Your daily glow ✨',
];

/** Every workout-day line that fits her, best first (her goals, then general ones). */
export function workoutCandidates(ctx: MessageContext, title: string, i: number): string[] {
  const n = ctx.name ? `${ctx.name}, ` : '';
  const mine = ctx.goals.length
    ? [ctx.goals[i % ctx.goals.length], ...ctx.goals].flatMap((g) => WORKOUT_BY_GOAL[g].map((f) => f(title)))
    : [];
  return [...new Set([...mine, ...WORKOUT_GENERAL.map((f) => f(title, n))])];
}

/** Every rest-day line for her goals (empty when she has none). */
export function restCandidates(ctx: MessageContext): string[] {
  return ctx.goals.flatMap((g) => REST_BY_GOAL[g]);
}

/** The workout-day reminder: her feeling goal, or proof from her own workouts every third time. */
export function workoutMessage(ctx: MessageContext, title: string, when: Date, i: number): { title: string; body: string } {
  const n = ctx.name ? `${ctx.name}, ` : '';
  if (ctx.proof && i % 3 === 1) return { title: 'Workout day 💪', body: `${ctx.proof} ${title} is ready when you are.` };
  if (!ctx.goals.length) return { title: 'Workout day 💪', body: `${n}${title} is ready. Even a short session counts.` };
  const goal = ctx.goals[i % ctx.goals.length];
  return { title: 'Workout day 💪', body: pick(WORKOUT_BY_GOAL[goal], dayNumber(when))(title) };
}

/** The rest-day message, or null to use the general morning messages. */
export function restMessage(ctx: MessageContext, when: Date): string | null {
  if (!ctx.goals.length) return null;
  const d = dayNumber(when);
  const goal = ctx.goals[d % ctx.goals.length];
  return pick(REST_BY_GOAL[goal], Math.floor(d / ctx.goals.length));
}

/** Near the end of a week that still needs workouts. */
export function weekAtRiskMessage(ctx: MessageContext, left: number, passAvailable: boolean): { title: string; body: string } {
  const workouts = left === 1 ? 'One workout' : `${left} workouts`;
  if (ctx.streakWeeks >= 1) {
    const keep = `${workouts} left to keep your ${ctx.streakWeeks}-week streak.`;
    return {
      title: `Your ${ctx.streakWeeks}-week streak 🔥`,
      body: `${keep} ${passAvailable ? 'Short on time? 15 minutes still counts.' : 'A short session is enough.'}`,
    };
  }
  return { title: 'This week 🌱', body: `${workouts} left to finish your week. Future you will be glad you went.` };
}

/** After a few days without training: warm, no catching up. */
export function winBackMessage(daysAway: number): { title: string; body: string } {
  if (daysAway <= 3) return { title: 'Whenever you’re ready', body: 'No catching up needed. A gentle 15 minutes will help you feel like you again.' };
  if (daysAway <= 7) return { title: 'No pressure, just you', body: 'It’s been a week, and that’s okay. Start small today and let it feel good.' };
  return { title: 'We saved your spot', body: 'Whenever you’re ready, one short session is all it takes to get going again.' };
}
