import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Linking } from 'react-native';
import type { HealthApi } from './types';

// HealthKit is native code: it is in development and store builds, not in Expo Go.
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
type HK = typeof import('@kingstinct/react-native-healthkit');
const hk = (): HK | null => {
  if (inExpoGo) return null;
  try {
    // Loaded lazily so Expo Go (which lacks this native module) doesn't crash on import.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@kingstinct/react-native-healthkit') as HK;
  } catch {
    return null;
  }
};

const SHARE = ['HKWorkoutTypeIdentifier', 'HKQuantityTypeIdentifierActiveEnergyBurned'] as const;
const READ = ['HKQuantityTypeIdentifierBodyMass'] as const;

export const health: HealthApi = {
  name: 'Apple Health',
  isAvailable: async () => {
    const k = hk();
    return !!k && k.isHealthDataAvailable();
  },
  connect: async () => {
    const k = hk();
    if (!k || !k.isHealthDataAvailable()) return false;
    // iOS never tells an app whether reading was allowed; the sheet itself is the answer we get.
    return k.requestAuthorization({ toShare: SHARE, toRead: READ });
  },
  saveWorkout: async (w) => {
    const k = hk();
    if (!k) return;
    const energy = w.kcal
      ? [{ quantityType: 'HKQuantityTypeIdentifierActiveEnergyBurned' as const, quantity: w.kcal, unit: 'kcal', startDate: w.start, endDate: w.end }]
      : [];
    await k.saveWorkoutSample(k.WorkoutActivityType.traditionalStrengthTraining, energy, w.start, w.end, w.kcal ? { energyBurned: w.kcal } : undefined, {
      HKExternalUUID: w.id,
      HKWorkoutBrandName: 'Allbody Plus',
    });
  },
  latestWeightKg: async () => {
    const k = hk();
    if (!k) return null;
    const s = await k.getMostRecentQuantitySample('HKQuantityTypeIdentifierBodyMass', 'kg');
    return s ? Math.round(s.quantity * 10) / 10 : null;
  },
  openSettings: () => {
    Linking.openURL('x-apple-health://').catch(() => Linking.openSettings());
  },
};
export type { HealthWorkout } from './types';
