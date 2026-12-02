// Onboarding questions. Each answer maps onto columns in `profiles` and `gym_profiles`.
// Order matters: this is the order she sees them.
import { FEELING_GOALS } from '@/lib/feelings';
import { minutesLabel, SESSION_MINUTES } from '@/lib/time';

export type AnswerKey = 'goal' | 'feel' | 'experience' | 'joints' | 'days' | 'minutes' | 'equipment' | 'safety';

export interface Option {
  value: string;
  label: string;
  description?: string;
  exclusive?: boolean; // in multi-select, picking this clears the others (e.g. "None")
}

/** A scroll wheel inside a screen that asks two short things at once (days + minutes). */
export interface Section {
  key: AnswerKey;
  label: string;
  options: Option[];
  unit?: string; // shown beside the chosen value on the wheel
  format?: (v: string) => string; // how each value reads on the wheel ("1 hr 30")
  defaultValue: string; // where the wheel starts; counts as her answer if she doesn't scroll
}

export interface Step {
  key: AnswerKey;
  title: string;
  subtitle?: string;
  multi?: boolean;
  max?: number; // in multi-select, the most she can pick; a new pick replaces the oldest
  optional?: boolean; // shows "Skip"
  options: Option[];
  sections?: Section[]; // when set, the screen shows these chip rows instead of option cards
  showIf?: (a: Answers) => boolean;
}

export type Answers = Partial<Record<AnswerKey, string | string[]>>;

// Only questions that change her plan are asked here. Life stage, GLP-1 and work schedule
// live in Settings → About you, where she can add them once she trusts the app.
export const STEPS: Step[] = [
  {
    key: 'goal',
    title: 'What would you most like from your training?',
    options: [
      { value: 'get_stronger', label: 'Get stronger', description: 'Lift more, feel capable every day' },
      { value: 'tone_up', label: 'Tone up', description: 'Firmer, more defined muscles' },
      { value: 'lose_fat_keep_muscle', label: 'Lose fat, keep muscle', description: 'Great if you are on a GLP-1 or cutting back' },
      { value: 'move_without_pain', label: 'Move without pain', description: 'Ease stiff joints and aches' },
      { value: 'maintain', label: 'Stay where I am', description: 'Keep my strength and keep showing up' },
    ],
  },
  {
    // Not used to build the plan: it sets the tone of her reminders and messages.
    key: 'feel',
    title: 'How do you want to feel?',
    subtitle: 'Pick up to two. We’ll keep reminding you why you started.',
    multi: true,
    max: 2,
    options: FEELING_GOALS.map((g) => ({ value: g.value, label: g.label, description: g.description })),
  },
  {
    key: 'experience',
    title: 'How familiar are you with strength training?',
    options: [
      { value: 'new', label: 'New to it', description: "I've never really lifted weights" },
      { value: 'some', label: 'Some experience', description: "I've done it on and off" },
      { value: 'experienced', label: 'Experienced', description: 'I train regularly and know the main lifts' },
    ],
  },
  {
    key: 'joints',
    title: 'Anything we should be gentle with?',
    subtitle: "Choose all that apply. We'll use gentler versions of exercises that load them.",
    multi: true,
    options: [
      { value: 'knee', label: 'Knees' },
      { value: 'hip', label: 'Hips' },
      { value: 'back', label: 'Lower back' },
      { value: 'shoulder', label: 'Shoulders' },
      { value: 'wrist', label: 'Wrists' },
      { value: 'floor', label: 'Getting down to the floor', description: "We'll use standing, wall and chair versions" },
      { value: 'none', label: 'None of these', exclusive: true },
    ],
  },
  {
    key: 'days',
    title: 'How much time can you give it?',
    subtitle: 'Start with what feels doable. You can change it anytime.',
    options: [],
    sections: [
      {
        key: 'days',
        label: 'Days a week',
        unit: 'days',
        defaultValue: '3',
        options: ['2', '3', '4', '5', '6'].map((d) => ({ value: d, label: d, description: `${d} days a week` })),
      },
      {
        key: 'minutes',
        label: 'Time each session',
        defaultValue: '30',
        format: (v) => minutesLabel(Number(v)),
        options: SESSION_MINUTES.map(String).map((m) => ({ value: m, label: m, description: minutesLabel(Number(m)) })),
      },
    ],
  },
  {
    key: 'equipment',
    title: 'Where will you train?',
    subtitle: 'You can fine-tune your equipment in Settings anytime.',
    options: [
      { value: 'gym', label: 'Commercial gym', description: 'Machines, cables and free weights' },
      { value: 'home', label: 'Home gym', description: 'Dumbbells and resistance bands' },
      { value: 'both', label: 'Both', description: 'Gym days and home days. Any exercise can be swapped in one tap' },
    ],
  },
  {
    key: 'safety',
    title: 'A quick safety check',
    subtitle: 'Do any of these apply to you? Choose all that do.',
    multi: true,
    options: [
      { value: 'heart', label: 'A doctor has said I have a heart condition' },
      { value: 'chest_pain', label: 'I get chest pain when active' },
      { value: 'dizzy', label: 'I lose balance from dizziness or have fainted recently' },
      { value: 'bp', label: 'My blood pressure is not well controlled' },
      { value: 'bone_joint', label: 'A doctor said exercise could worsen a bone or joint problem' },
      { value: 'none', label: 'None of these apply to me', exclusive: true },
    ],
  },
];

export function visibleSteps(answers: Answers): Step[] {
  return STEPS.filter((s) => !s.showIf || s.showIf(answers));
}

/** For the "3 of 6" counter. */
export function countedSteps(answers: Answers): Step[] {
  return visibleSteps(answers);
}

export function isAnswered(step: Step, answers: Answers): boolean {
  if (step.optional) return true;
  if (step.sections) return true; // the wheels always hold a value (their default until she scrolls)
  const keys = [step.key];
  return keys.every((k) => {
    const v = answers[k];
    return Array.isArray(v) ? v.length > 0 : !!v;
  });
}
