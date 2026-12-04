export interface HealthWorkout {
  start: Date;
  end: Date;
  kcal: number | null;
  title: string;
  id: string; // our workout id, so a workout is never saved twice
}

export interface HealthApi {
  /** "Apple Health", "Health Connect", or null where there is none (web, Expo Go). */
  name: string | null;
  isAvailable(): Promise<boolean>;
  /** Shows the system permission sheet. True when she allowed at least saving workouts. */
  connect(): Promise<boolean>;
  saveWorkout(w: HealthWorkout): Promise<void>;
  /** Her most recent body weight in kg, or null. */
  latestWeightKg(): Promise<number | null>;
  /** Opens the system screen where she can change what the app may access. */
  openSettings(): void;
}
