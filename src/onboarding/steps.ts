// Onboarding questions. Each answer maps onto columns in `profiles` and `gym_profiles`.
// Order matters: this is the order she sees them.

export type AnswerKey =
  | 'goal'
  | 'experience'
  | 'lifeStage'
  | 'glp1'
  | 'glp1Day'
  | 'joints'
  | 'floor'
  | 'days'
  | 'minutes'
  | 'schedule'
  | 'equipment'
  | 'focus'
  | 'country'
  | 'safety';

export interface Option {
  value: string;
  label: string;
  description?: string;
  exclusive?: boolean; // in multi-select, picking this clears the others (e.g. "None")
}

export interface Step {
  key: AnswerKey;
  title: string;
  subtitle?: string;
  multi?: boolean;
  optional?: boolean; // shows "Skip"
  options: Option[];
  showIf?: (a: Answers) => boolean;
}

export type Answers = Partial<Record<AnswerKey, string | string[]>>;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const STEPS: Step[] = [
  {
    key: 'goal',
    title: 'What would you most like from your training?',
    options: [
      { value: 'get_stronger', label: 'Get stronger', description: 'Lift more, feel capable every day' },
      { value: 'tone_up', label: 'Tone up', description: 'Firmer, more defined muscles' },
      { value: 'lose_fat_keep_muscle', label: 'Lose fat, keep muscle', description: 'Great if you are on a GLP-1 or cutting back' },
      { value: 'move_without_pain', label: 'Move without pain', description: 'Ease stiff joints and aches' },
      { value: 'maintain', label: 'Stay where I am', description: 'Keep what I have as I age' },
    ],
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
    key: 'lifeStage',
    title: 'Where are you in the menopause transition?',
    subtitle: 'Hormones change how muscle and bone respond to training, so this helps us plan well.',
    options: [
      { value: 'pre', label: 'Regular periods', description: 'No changes yet' },
      { value: 'peri', label: 'Perimenopause', description: 'Irregular periods, hot flashes or other changes' },
      { value: 'post', label: 'Post-menopause', description: '12 months or more without a period' },
      { value: 'unsure', label: "I'm not sure" },
    ],
  },
  {
    key: 'glp1',
    title: 'Are you taking a GLP-1 medication?',
    subtitle: 'For example Ozempic, Wegovy, Mounjaro or Zepbound. We only store yes or no.',
    options: [
      { value: 'yes', label: 'Yes', description: "We'll prioritize keeping your muscle" },
      { value: 'no', label: 'No' },
    ],
  },
  {
    key: 'glp1Day',
    title: 'Which day do you usually take your dose?',
    subtitle: 'We can keep that day a little lighter if it leaves you tired or queasy.',
    optional: true,
    showIf: (a) => a.glp1 === 'yes',
    options: WEEKDAYS.map((d, i) => ({ value: String(i), label: d })),
  },
  {
    key: 'joints',
    title: 'Do any joints need extra care?',
    subtitle: "Choose all that apply. We'll use gentler versions of exercises that load them.",
    multi: true,
    options: [
      { value: 'knee', label: 'Knees' },
      { value: 'hip', label: 'Hips' },
      { value: 'back', label: 'Lower back' },
      { value: 'shoulder', label: 'Shoulders' },
      { value: 'wrist', label: 'Wrists' },
      { value: 'none', label: 'None of these', exclusive: true },
    ],
  },
  {
    key: 'floor',
    title: 'Is getting down to the floor and back up comfortable?',
    options: [
      { value: 'yes', label: 'Yes, floor work is fine' },
      { value: 'no_floor', label: "I'd rather avoid the floor", description: "We'll use standing, wall and chair versions" },
    ],
  },
  {
    key: 'days',
    title: 'How many days a week can you train?',
    subtitle: 'Start with what feels doable. You can change it anytime.',
    options: [
      { value: '2', label: '2 days' },
      { value: '3', label: '3 days', description: 'Most popular' },
      { value: '4', label: '4 days' },
      { value: '5', label: '5 days' },
      { value: '6', label: '6 days' },
    ],
  },
  {
    key: 'minutes',
    title: 'How long do you want each session to be?',
    options: [
      { value: '10', label: '10 minutes', description: 'Quick and focused' },
      { value: '20', label: '20 minutes' },
      { value: '30', label: '30 minutes', description: 'Most popular' },
      { value: '45', label: '45 minutes' },
      { value: '60', label: '60 minutes' },
    ],
  },
  {
    key: 'schedule',
    title: 'What does your work schedule look like?',
    subtitle: "If you work shifts, we'll plan around them and skip the days after nights.",
    options: [
      { value: 'standard', label: 'Regular daytime hours', description: 'Or retired / not working' },
      { value: 'rotating', label: 'Rotating shifts' },
      { value: 'nights', label: 'Mostly night shifts' },
      { value: 'on_call', label: 'On call' },
    ],
  },
  {
    key: 'equipment',
    title: 'What equipment do you have?',
    subtitle: 'Choose all that apply. A chair and a wall are always included.',
    multi: true,
    options: [
      { value: 'dumbbells', label: 'Dumbbells' },
      { value: 'bands', label: 'Resistance bands' },
      { value: 'kettlebell', label: 'Kettlebell' },
      { value: 'bench', label: 'Bench or sturdy step' },
      { value: 'machine', label: 'Gym machines' },
      { value: 'cable', label: 'Cable machine' },
      { value: 'none', label: 'None, just my body', exclusive: true },
    ],
  },
  {
    key: 'focus',
    title: 'Any areas you would like to focus on?',
    subtitle: 'Optional. Choose up to three.',
    multi: true,
    optional: true,
    options: [
      { value: 'glutes', label: 'Glutes' },
      { value: 'legs', label: 'Legs' },
      { value: 'back', label: 'Back and posture' },
      { value: 'arms', label: 'Arms' },
      { value: 'core', label: 'Core' },
      { value: 'shoulders', label: 'Shoulders' },
    ],
  },
  {
    key: 'country',
    title: 'Where do you live?',
    options: [
      { value: 'CA', label: 'Canada', description: 'Weights in kilograms' },
      { value: 'US', label: 'United States', description: 'Weights in pounds' },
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

/** For the "3 of 14" counter: include conditional questions until we know they will be skipped. */
export function countedSteps(answers: Answers): Step[] {
  return STEPS.filter((s) => !s.showIf || s.showIf(answers) || answers[s.key === 'glp1Day' ? 'glp1' : s.key] === undefined);
}

export function isAnswered(step: Step, answers: Answers): boolean {
  const v = answers[step.key];
  if (step.optional) return true;
  return Array.isArray(v) ? v.length > 0 : !!v;
}

export const weekdayName = (i: number) => WEEKDAYS[i];
