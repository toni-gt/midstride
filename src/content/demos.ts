import { supabaseUrl } from '@/lib/supabase';

// Start/finish demonstration photos for each exercise, stored in the public "exercise-demos" bucket:
//   <slug>/start.webp, <slug>/end.webp (640 px) and <slug>/thumb.webp (192 px, finish position).
// WebP: the same pictures at about a third of the size of the original JPEGs, so they arrive much faster.
// Bump DEMO_VERSION after replacing images so phones fetch the new files instead of cached ones.
const DEMO_VERSION = 8;
const BASE = `${supabaseUrl}/storage/v1/object/public/exercise-demos`;

const AVAILABLE = new Set([
  '45-back-extension',
  'ankle-circles',
  'arm-circles',
  'assisted-pull-up-machine',
  'band-face-pull',
  'band-hamstring-curl',
  'band-pull-apart',
  'band-spanish-squat',
  'band-straight-arm-pulldown',
  'banded-good-morning',
  'banded-overhead-press',
  'banded-pulldown',
  'banded-seated-row',
  'banded-side-step',
  'banded-standing-kickback',
  'bird-dog',
  'bodyweight-hip-hinge',
  'brisk-walk',
  'cable-biceps-curl',
  'cable-face-pull',
  'cable-glute-kickback',
  'cable-triceps-pushdown',
  'calf-raise',
  'cat-cow',
  'chest-press-machine',
  'dead-bug',
  'doorway-chest-stretch',
  'dumbbell-bent-over-row',
  'dumbbell-biceps-curl',
  'dumbbell-chest-press',
  'dumbbell-floor-press',
  'dumbbell-front-raise',
  'dumbbell-hammer-curl',
  'dumbbell-lateral-raise',
  'dumbbell-romanian-deadlift',
  'dumbbell-split-squat',
  'dumbbell-sumo-squat',
  'elliptical',
  'farmer-carry',
  'figure-4-glute-stretch',
  'glute-bridge',
  'goblet-squat',
  'heel-drops',
  'heel-to-toe-walk',
  'hip-abduction-machine',
  'hip-adduction-machine',
  'hip-circles',
  'hip-flexor-stretch',
  'hip-thrust',
  'incline-plank',
  'incline-push-up',
  'incline-treadmill-walk',
  'kettlebell-deadlift',
  'lat-pulldown',
  'leg-curl',
  'leg-extension',
  'leg-press',
  'leg-swings',
  'marching-with-arm-swings',
  'one-arm-dumbbell-row',
  'overhead-triceps-extension',
  'pallof-press',
  'pec-deck',
  'pelvic-floor-breathing',
  'prone-y-t-raise',
  'reverse-lunge',
  'rowing-machine',
  'seated-adductor-squeeze',
  'seated-band-abduction',
  'seated-cable-row',
  'seated-calf-raise-machine',
  'seated-cat-cow',
  'seated-dumbbell-shoulder-press',
  'seated-hamstring-stretch',
  'seated-knee-extension',
  'seated-knee-lifts',
  'seated-marching',
  'seated-spinal-twist',
  'shopping-bag-carry',
  'shoulder-press-machine',
  'side-lying-leg-raise',
  'single-leg-stand',
  'sit-to-stand',
  'smith-machine-squat',
  'standing-band-chest-press',
  'standing-calf-stretch',
  'standing-hamstring-curl',
  'standing-hip-opener',
  'standing-march-hold',
  'standing-oblique-crunch',
  'standing-quad-stretch',
  'standing-side-leg-raise',
  'standing-step-touch-cardio',
  'stationary-bike',
  'step-touch',
  'step-up',
  'suitcase-carry',
  'supported-single-leg-rdl',
  'supported-split-squat',
  'thoracic-open-book',
  'torso-rotations',
  'wall-angels',
  'wall-push-up',
  'wall-sit',
  'wall-slide',
]);

// Versions that move differently from the standard exercise get their own photos, in
// <slug>--<kind>/ (e.g. goblet-squat--seated is a sit-to-stand from a bench holding a dumbbell).
// Any seat or support is a gym bench, never a chair.
const VARIANTS = new Set([
  'band-pull-apart--seated',
  'banded-overhead-press--seated',
  'banded-side-step--seated',
  'banded-standing-kickback--seated',
  'bird-dog--standing',
  'calf-raise--seated',
  'cat-cow--seated',
  'dead-bug--seated',
  'dumbbell-biceps-curl--seated',
  'dumbbell-lateral-raise--seated',
  'glute-bridge--standing',
  'goblet-squat--seated',
  'hip-circles--seated',
  'incline-plank--low_impact',
  'marching-with-arm-swings--seated',
  'overhead-triceps-extension--seated',
  'pallof-press--seated',
  'prone-y-t-raise--standing',
  'reverse-lunge--low_impact',
  'thoracic-open-book--seated',
  'wall-push-up--seated',
]);

// Versions that are really another exercise's movement and reuse its photos.
const ALIASES: Record<string, string> = {
  'one-arm-dumbbell-row--seated': 'banded-seated-row',
  'sit-to-stand--harder': 'goblet-squat--seated',
};

export function demoSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type Demo = { thumb: string; start: string; end: string };

/**
 * Demo image URLs for an exercise, or null when it has none yet. Pass the version (`kind`)
 * when known: versions that move differently show their own photos, the rest show the standard ones.
 */
export function demoFor(name: string, kind?: string | null): Demo | null {
  const base = demoSlug(name);
  const key = kind ? `${base}--${kind}` : '';
  const folder = key && VARIANTS.has(key) ? key : key && ALIASES[key] ? ALIASES[key] : AVAILABLE.has(base) ? base : null;
  if (!folder) return null;
  const url = (file: string) => `${BASE}/${folder}/${file}.webp?v=${DEMO_VERSION}`;
  return { thumb: url('thumb'), start: url('start'), end: url('end') };
}

/** Gym photos of the same model shown at the top of each onboarding screen. */
// The days/minutes screen has no photo (the walking photo was dropped).
export type OnboardingScene = 'goal' | 'experience' | 'joints' | 'equipment' | 'safety' | 'building' | 'ready';

// v5: four different women (no one more than twice), each on different gym equipment; bump to refresh phone caches.
const OB_VERSION = 8;

export function onboardingPhoto(scene: string): string | null {
  const known: OnboardingScene[] = ['goal', 'experience', 'joints', 'equipment', 'safety', 'building', 'ready'];
  if (!known.includes(scene as OnboardingScene)) return null;
  return `${BASE}/ob-${scene}/photo.webp?v=${OB_VERSION}`;
}

/** The model photos behind the Exercises body map: standing facing the camera, and from behind. */
export function bodyMapPhoto(view: 'front' | 'back'): string {
  const folder = view === 'front' ? 'standing-side-leg-raise' : 'body-map-back-v2';
  return `${BASE}/${folder}/start.webp?v=${DEMO_VERSION}`;
}

/** Photo of the model meditating, shown on rest days. */
export function restPhoto(): string {
  return `${BASE}/ob-rest/photo.webp?v=${DEMO_VERSION}`;
}

/** Every exercise's small photo, so the whole library can be saved on the phone ahead of time. */
export function allDemoThumbs(): string[] {
  const folders = [...AVAILABLE, ...VARIANTS];
  return folders.map((f) => `${BASE}/${f}/thumb.webp?v=${DEMO_VERSION}`);
}
