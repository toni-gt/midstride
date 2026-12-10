import type { FitnessGoal } from './types';

// Ready-made plans in the Library. Choosing one updates her profile
// (days, minutes, goal) and rebuilds the plan with generate_plan(p_program = id).
// The id matches program_styles.key in the database, which gives each program its
// own sessions, split and settings; it still respects her joints, equipment and life stage.
export interface Program {
  id: string;
  name: string;
  goalLabel: string; // shown bold italic on the card
  goal: FitnessGoal;
  days: number;
  minutes: 10 | 20 | 30 | 45 | 60;
  weeks: number;
  blurb: string;
  forWho: string[];
  /** Built around gym machines and cables. */
  needsGym?: boolean;
  /** Which challenge track it belongs to. */
  track?: Track;
  /** Cover photo to use (a program id in assets/programs). Defaults to the program's own id. */
  cover?: string;
}

export type Track = 'soft-start' | 'tone-up' | 'strong-era' | 'booty-builder';

export const TRACKS: { value: Track; label: string }[] = [
  { value: 'soft-start', label: 'Soft Start' },
  { value: 'tone-up', label: 'Summer Body Tone Up' },
  { value: 'strong-era', label: 'Strong Era' },
  { value: 'booty-builder', label: 'Booty Builder' },
];

// The challenges: four tracks (Booty Builder added) (Soft Start, Summer Body Tone Up, Strong Era) for every
// training week from 1 to 7 days. Each id matches a program_styles row in the database.
// At 6 and 7 days a week, one or two days each week are light "Glow & recover" days.
function c(
  track: Track,
  days: number,
  weeks: number,
  minutes: Program['minutes'],
  name: string,
  blurb: string,
  forWho: string[],
  cover: string,
): Program {
  const goal: FitnessGoal =
    track === 'soft-start' ? 'move_without_pain' : track === 'tone-up' || track === 'booty-builder' ? 'tone_up' : 'get_stronger';
  return {
    id: `${track}-${days}x`,
    name,
    goalLabel: TRACKS.find((t) => t.value === track)!.label,
    goal,
    days,
    minutes,
    weeks,
    blurb,
    forWho,
    track,
    cover,
  };
}

export const PROGRAMS: Program[] = [
  // 1 day a week
  c('soft-start', 1, 2, 20, 'One day, one win', 'One gentle session a week to get your body moving again, no pressure.', ['Brand new to exercise', 'Very busy weeks', 'Coming back after a break'], 'joint-kind'),
  c('tone-up', 1, 4, 45, 'One and done', 'One full-body session a week that works every curve, top to bottom.', ['Only one free day', 'Some energy to give', 'Home or gym'], 'muscle-keeper'),
  c('strong-era', 1, 8, 45, 'One big lift day', 'One focused strength day a week with steady progress on the big lifts.', ['One free day a week', 'Wants real strength', 'Home or gym'], 'strong-bones'),
  // 2 days a week
  c('soft-start', 2, 2, 10, 'Ten minutes, ten out of ten', 'Two short sessions a week to build the habit without wearing you out.', ['New to strength training', 'Busy or tired weeks', 'Short on time'], 'ten-minute-start'),
  c('tone-up', 2, 4, 30, 'Night shift, right lift', 'Two full-body sessions that fit around nights, on-call and busy rotas.', ['Nurses and shift workers', 'Unpredictable weeks', 'Two days to spare'], 'shift-worker'),
  c('strong-era', 2, 8, 45, 'Strong bones, strong babe', 'Steady, progressive lifting that builds strong bones and muscle for life.', ['Building real strength', 'Full body each session', 'Long-term bone health'], 'gym-strength'),
  // 3 days a week
  c('soft-start', 3, 3, 10, 'Soft moves, strong girl', 'Gentler versions, more mobility and no jumping, still progressive.', ['Sore knees, hips or back', 'Low-impact only', 'Confidence first'], 'joint-kind'),
  c('tone-up', 3, 6, 30, 'Keep the curves, lose the stress', 'Strength in every session so weight loss comes from fat, not muscle.', ['On a GLP-1 medication', 'Losing weight', 'Three days a week'], 'muscle-keeper'),
  c('strong-era', 3, 13, 45, 'Lift heavy, feel light', 'Three full-body sessions a week with lower reps and longer rests on the big lifts.', ['Some lifting experience', 'Strength over sweat', 'In it for 90 days'], 'gym-strength'),
  // 4 days a week
  c('soft-start', 4, 3, 10, 'Little and often', 'Four quick, gentle sessions a week so moving becomes part of your day.', ['Likes a routine', 'Short sessions', 'Low-impact'], 'ten-minute-start'),
  c('tone-up', 4, 6, 45, 'Top glow, bottom flow', 'Two lower-body days for glutes and legs, two upper-body days for balance.', ['Glute and leg focus', 'Some experience', 'Four days a week'], 'gym-glutes'),
  c('strong-era', 4, 13, 45, 'Upper, lower, power', 'Upper- and lower-body days on repeat, getting a little stronger every week.', ['Some lifting experience', 'Four days a week', 'In it for 90 days'], 'upper-lower'),
  // 5 days a week
  c('soft-start', 5, 3, 10, 'Weekday glow', 'Five short, gentle sessions, Monday to Friday, then rest all weekend.', ['Loves a weekday routine', 'Short sessions', 'Low-impact'], 'joint-kind'),
  c('tone-up', 5, 4, 30, 'Peach goals, peach glow', 'Push, pull and leg days that shape your whole body in 30 minutes.', ['Visible tone', 'Five days a week', 'Home or gym'], 'gym-glutes'),
  c('strong-era', 5, 8, 45, 'Push it, pull it, own it', 'A classic five-day split for women who love to train.', ['Experienced lifters', 'Five days a week', 'Home or gym'], 'push-pull-legs'),
  // 6 days a week
  c('soft-start', 6, 2, 10, 'Almost every day, the easy way', 'Five gentle sessions and one light recovery day each week.', ['Wants a daily habit', 'Short sessions', 'Low-impact'], 'ten-minute-start'),
  c('tone-up', 6, 4, 30, "Sun's out, tone out", 'Five shaping sessions and one light recovery day each week.', ['Ready to commit', 'Visible tone', 'Six days a week'], 'upper-lower'),
  c('strong-era', 6, 8, 45, 'Six days strong', 'Five strength days and one light recovery day each week.', ['Experienced lifters', 'Six days a week', 'Home or gym'], 'machine-starter'),
  // 7 days a week
  c('soft-start', 7, 2, 10, 'Move a little, every day', 'Five gentle sessions and two light recovery days, so you move every day.', ['Wants a daily habit', 'Short sessions', 'Low-impact'], 'joint-kind'),
  c('tone-up', 7, 3, 20, 'Glow every day', 'Five shaping sessions and two light recovery days, every day for three weeks.', ['All in', 'Short sessions', 'Every day'], 'muscle-keeper'),
  c('strong-era', 7, 6, 30, 'Every day, stronger', 'Five strength days and two light recovery days, every day for six weeks.', ['Experienced lifters', 'Every day', 'Home or gym'], 'push-pull-legs'),
  // Booty Builder: glute-first training, 1 to 7 days a week
  c('booty-builder', 1, 4, 45, 'Peach day', 'One glute-focused session a week: thrusts, hinges and lunges.', ['Glute focus', 'One free day', 'Home or gym'], 'gym-glutes'),
  c('booty-builder', 2, 6, 45, 'Lift it, shape it', 'Two booty days a week with a little upper body in each.', ['Glute focus', 'Two days a week', 'Home or gym'], 'upper-lower'),
  c('booty-builder', 3, 8, 45, 'Thrust, hinge, glow', 'Three glute-first workouts: thrust and hinge, squat and lunge, pump and shape.', ['Glute focus', 'Three days a week', 'Home or gym'], 'gym-glutes'),
  c('booty-builder', 4, 13, 45, 'Booty era', 'Three booty days and one upper-body day every week for 90 days.', ['Glute focus', 'In it for 90 days', 'Home or gym'], 'gym-glutes'),
  c('booty-builder', 5, 8, 45, 'Glutes on repeat', 'Booty days with an upper-body day in between, five days a week.', ['Experienced lifters', 'Five days a week', 'Home or gym'], 'upper-lower'),
  c('booty-builder', 6, 6, 30, 'Built from behind', 'Five booty-first sessions and one light recovery day each week.', ['Ready to commit', 'Glute focus', 'Six days a week'], 'gym-glutes'),
  c('booty-builder', 7, 4, 30, 'Every day is leg day', 'Five glute sessions and two light recovery days, every day for 28 days.', ['All in', 'Glute focus', 'Every day'], 'upper-lower'),
];

/** Earlier programs, kept so plans already started on them still show their name. */
const LEGACY: Program[] = [
  {
    id: 'ten-minute-start',
    name: 'Ten minutes, ten out of ten',
    goalLabel: 'Ease in',
    goal: 'move_without_pain',
    days: 2,
    minutes: 10,
    weeks: 4,
    blurb: 'Two short sessions a week to build the habit without wearing you out.',
    forWho: ['New to strength training', 'Busy or tired weeks', 'Coming back after a break'],
  },
  {
    id: 'strong-bones',
    name: 'Strong bones, strong babe',
    goalLabel: 'Bone & muscle',
    goal: 'get_stronger',
    days: 3,
    minutes: 30,
    weeks: 8,
    blurb: 'Steady, progressive lifting that builds strong bones and muscle for life.',
    forWho: ['Building real strength', 'Full body each session', 'Long-term bone health'],
  },
  {
    id: 'muscle-keeper',
    name: 'Keep the curves, lose the stress',
    goalLabel: 'Protect muscle',
    goal: 'lose_fat_keep_muscle',
    days: 3,
    minutes: 20,
    weeks: 6,
    blurb: 'Strength in every session so weight loss comes from fat, not muscle.',
    forWho: ['On a GLP-1 medication', 'Losing weight', 'Short sessions'],
  },
  {
    id: 'joint-kind',
    name: 'Soft moves, strong girl',
    goalLabel: 'Move without pain',
    goal: 'move_without_pain',
    days: 3,
    minutes: 20,
    weeks: 6,
    blurb: 'Gentler versions, more mobility and no jumping, still progressive.',
    forWho: ['Sore knees, hips or back', 'Low-impact only', 'Confidence first'],
  },
  {
    id: 'upper-lower',
    name: 'Top glow, bottom flow',
    goalLabel: 'Tone & shape',
    goal: 'tone_up',
    days: 4,
    minutes: 45,
    weeks: 8,
    blurb: 'Four days split into upper- and lower-body sessions for more focused work.',
    forWho: ['Some experience', 'Gym or well-equipped home', 'Visible tone'],
  },
  {
    id: 'shift-worker',
    name: 'Night shift, right lift',
    goalLabel: 'Fits your rota',
    goal: 'maintain',
    days: 2,
    minutes: 20,
    weeks: 6,
    blurb: 'A light schedule that re-plans around nights and on-call weeks.',
    forWho: ['Nurses and shift workers', 'Unpredictable weeks', 'Keep what you have built'],
  },
  {
    id: 'push-pull-legs',
    name: 'Push it, pull it, own it',
    goalLabel: 'Get stronger',
    goal: 'get_stronger',
    days: 5,
    minutes: 45,
    weeks: 8,
    blurb: 'A classic five-day split for women who love being in the gym.',
    forWho: ['Experienced lifters', 'Full gym access', 'Five days a week'],
    needsGym: true,
  },
  {
    id: 'machine-starter',
    name: 'New girl, new gym, new me',
    goalLabel: 'Gym, made easy',
    goal: 'get_stronger',
    days: 3,
    minutes: 30,
    weeks: 8,
    blurb: 'Learn the gym one machine at a time: leg press, chest press, pulldown and more, with simple settings to follow.',
    forWho: ['New to the gym', 'Prefer machines to free weights', 'Three days a week'],
    needsGym: true,
  },
  {
    id: 'gym-glutes',
    name: 'Peach goals, peach glow',
    goalLabel: 'Lift & shape',
    goal: 'tone_up',
    days: 4,
    minutes: 45,
    weeks: 10,
    blurb: 'Two lower-body days built around hip thrusts, hip machines and leg curls, plus two upper-body days for balance.',
    forWho: ['Glute and leg focus', 'Gym access', 'Four days a week'],
    needsGym: true,
  },
  {
    id: 'gym-strength',
    name: 'Lift heavy, feel light',
    goalLabel: 'Lift heavier',
    goal: 'get_stronger',
    days: 3,
    minutes: 45,
    weeks: 12,
    blurb: 'Lower reps and longer rests on the big lifts, three full-body sessions a week, to build real strength.',
    forWho: ['Some lifting experience', 'Gym access', 'Strength over sweat'],
    needsGym: true,
  },
];

/**
 * The challenge name the app shows for a program, from its length:
 * 13 weeks as "90-Day Challenge", up to 4 weeks in days ("28-Day Challenge"), longer ones in weeks ("8-Week Challenge").
 */
export function challengeName(p: Pick<Program, 'weeks'>) {
  if (p.weeks === 13) return '90-Day Challenge';
  return p.weeks <= 4 ? `${p.weeks * 7}-Day Challenge` : `${p.weeks}-Week Challenge`;
}

export function programById(id: string) {
  return PROGRAMS.find((p) => p.id === id) ?? LEGACY.find((p) => p.id === id) ?? null;
}
