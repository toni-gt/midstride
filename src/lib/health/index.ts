// Web and other platforms: no health store.
import type { HealthApi } from './types';

export const health: HealthApi = {
  name: null,
  isAvailable: async () => false,
  connect: async () => false,
  saveWorkout: async () => {},
  latestWeightKg: async () => null,
  openSettings: () => {},
};
export type { HealthWorkout } from './types';
