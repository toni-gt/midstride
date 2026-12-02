import { supabaseUrl } from '@/lib/supabase';

// Start/finish demonstration photos for each exercise, stored in the public "exercise-demos" bucket:
//   <slug>/start.jpg, <slug>/end.jpg (640 px) and <slug>/thumb.jpg (192 px, finish position).
// Bump DEMO_VERSION after replacing images so phones fetch the new files instead of cached ones.
const DEMO_VERSION = 2;
const BASE = `${supabaseUrl}/storage/v1/object/public/exercise-demos`;

// Hip-hinge moves are left out until their photos show a flat back (the AI images rounded it):
// dumbbell-romanian-deadlift, banded-good-morning, bodyweight-hip-hinge. They show the icon meanwhile.
const AVAILABLE = new Set([
  'band-pull-apart',
  'banded-overhead-press',
  'banded-pulldown',
  'banded-seated-row',
  'banded-side-step',
  'banded-standing-kickback',
  'bird-dog',
  'calf-raise',
  'cat-cow',
  'chest-press-machine',
  'dead-bug',
  'doorway-chest-stretch',
  'dumbbell-biceps-curl',
  'dumbbell-chest-press',
  'dumbbell-floor-press',
  'dumbbell-lateral-raise',
  'farmer-carry',
  'glute-bridge',
  'goblet-squat',
  'heel-drops',
  'heel-to-toe-walk',
  'hip-circles',
  'hip-thrust',
  'incline-plank',
  'incline-push-up',
  'kettlebell-deadlift',
  'lat-pulldown',
  'leg-press',
  'marching-with-arm-swings',
  'one-arm-dumbbell-row',
  'overhead-triceps-extension',
  'pallof-press',
  'pelvic-floor-breathing',
  'prone-y-t-raise',
  'reverse-lunge',
  'seated-cable-row',
  'seated-dumbbell-shoulder-press',
  'seated-hamstring-stretch',
  'single-leg-stand',
  'sit-to-stand',
  'step-up',
  'supported-split-squat',
  'thoracic-open-book',
  'wall-push-up',
  'wall-sit',
]);

export function demoSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type Demo = { thumb: string; start: string; end: string };

/** Demo image URLs for an exercise, or null when it has none yet. */
export function demoFor(name: string): Demo | null {
  const slug = demoSlug(name);
  if (!AVAILABLE.has(slug)) return null;
  const url = (file: string) => `${BASE}/${slug}/${file}.jpg?v=${DEMO_VERSION}`;
  return { thumb: url('thumb'), start: url('start'), end: url('end') };
}

/** Gym photos of the same model shown at the top of each onboarding screen. */
// The days/minutes screen has no photo (the walking photo was dropped).
export type OnboardingScene = 'goal' | 'experience' | 'joints' | 'equipment' | 'safety' | 'building' | 'ready';

export function onboardingPhoto(scene: string): string | null {
  const known: OnboardingScene[] = ['goal', 'experience', 'joints', 'equipment', 'safety', 'building', 'ready'];
  if (!known.includes(scene as OnboardingScene)) return null;
  return `${BASE}/ob-${scene}/photo.jpg?v=${DEMO_VERSION}`;
}
