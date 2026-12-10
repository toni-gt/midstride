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
}

export const PROGRAMS: Program[] = [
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
 * up to 4 weeks in days ("28-Day Challenge"), longer ones in weeks ("8-Week Challenge").
 */
export function challengeName(p: Pick<Program, 'weeks'>) {
  return p.weeks <= 4 ? `${p.weeks * 7}-Day Challenge` : `${p.weeks}-Week Challenge`;
}

export function programById(id: string) {
  return PROGRAMS.find((p) => p.id === id) ?? null;
}
