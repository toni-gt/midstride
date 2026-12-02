import Constants, { ExecutionEnvironment } from 'expo-constants';
import type { HealthApi } from './types';

// Health Connect is native code: it is in development and store builds, not in Expo Go.
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
type HC = typeof import('react-native-health-connect');
const hc = (): HC | null => {
  if (inExpoGo) return null;
  try {
    // Loaded lazily so Expo Go (which lacks this native module) doesn't crash on import.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-health-connect') as HC;
  } catch {
    return null;
  }
};

let ready = false;
async function init(k: HC) {
  if (!ready) ready = await k.initialize();
  return ready;
}

const PERMISSIONS = [
  { accessType: 'write', recordType: 'ExerciseSession' },
  { accessType: 'write', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'Weight' },
] as const;

export const health: HealthApi = {
  name: 'Health Connect',
  isAvailable: async () => {
    const k = hc();
    if (!k) return false;
    try {
      return (await k.getSdkStatus()) === k.SdkAvailabilityStatus.SDK_AVAILABLE;
    } catch {
      return false;
    }
  },
  connect: async () => {
    const k = hc();
    if (!k || !(await init(k))) return false;
    const granted = await k.requestPermission([...PERMISSIONS]);
    return granted.some((p) => 'recordType' in p && p.recordType === 'ExerciseSession' && p.accessType === 'write');
  },
  saveWorkout: async (w) => {
    const k = hc();
    if (!k || !(await init(k))) return;
    const startTime = w.start.toISOString();
    const endTime = w.end.toISOString();
    await k.insertRecords([
      {
        recordType: 'ExerciseSession',
        exerciseType: k.ExerciseType.STRENGTH_TRAINING,
        title: w.title,
        startTime,
        endTime,
        metadata: { clientRecordId: `allbody-${w.id}` },
      },
      ...(w.kcal
        ? [
            {
              recordType: 'ActiveCaloriesBurned' as const,
              energy: { value: w.kcal, unit: 'kilocalories' as const },
              startTime,
              endTime,
              metadata: { clientRecordId: `allbody-kcal-${w.id}` },
            },
          ]
        : []),
    ]);
  },
  latestWeightKg: async () => {
    const k = hc();
    if (!k || !(await init(k))) return null;
    const { records } = await k.readRecords('Weight', {
      timeRangeFilter: { operator: 'after', startTime: new Date(Date.now() - 365 * 86400000).toISOString() },
      ascendingOrder: false,
      pageSize: 1,
    });
    const kg = records[0]?.weight.inKilograms;
    return kg ? Math.round(kg * 10) / 10 : null;
  },
  openSettings: () => {
    hc()?.openHealthConnectSettings();
  },
};
export type { HealthWorkout } from './types';
