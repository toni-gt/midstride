import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { endIsland } from '@/lib/island';
import type { LoggedSet, SessionItem, Source } from './api';

// The workout in progress. Kept on the phone so closing the app mid-workout loses nothing.
export interface ActiveSession {
  workoutId: string;
  source: Source;
  title: string;
  plannedWorkoutId?: string;
  units: 'metric' | 'imperial';
  startedAt: number;
  items: SessionItem[];
  index: number;
  logged: Record<string, LoggedSet[]>;
  skipped: string[];
}

const KEY = 'allbody.activeSession.v1';

function read(): ActiveSession | null {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? (JSON.parse(raw) as ActiveSession) : null;
  } catch {
    return null;
  }
}

function write(s: ActiveSession | null) {
  try {
    if (s) globalThis.localStorage?.setItem(KEY, JSON.stringify(s));
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    // Storage unavailable: the session still lives in memory.
  }
}

interface Ctx {
  session: ActiveSession | null;
  begin: (s: ActiveSession) => void;
  update: (fn: (s: ActiveSession) => ActiveSession) => void;
  clear: () => void;
}

const SessionCtx = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ActiveSession | null>(read);

  const begin = useCallback((s: ActiveSession) => {
    write(s);
    setSession(s);
  }, []);

  const update = useCallback((fn: (s: ActiveSession) => ActiveSession) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = fn(prev);
      write(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    write(null);
    setSession(null);
    endIsland();
  }, []);

  const value = useMemo(() => ({ session, begin, update, clear }), [session, begin, update, clear]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession() {
  const c = useContext(SessionCtx);
  if (!c) throw new Error('useSession must be inside SessionProvider');
  return c;
}

// ---------- Units ----------

export const KG_PER_LB = 0.45359237;

export function toDisplay(kg: number, units: 'metric' | 'imperial') {
  return units === 'imperial' ? Math.round(kg / KG_PER_LB) : Math.round(kg * 2) / 2;
}

/** Machines and cable stacks move in fixed steps: 5 lb or 2.5 kg. */
export function toDisplayFor(kg: number, units: 'metric' | 'imperial', machine: boolean) {
  if (!machine) return toDisplay(kg, units);
  return units === 'imperial' ? Math.max(5, Math.round(kg / KG_PER_LB / 5) * 5) : Math.max(2.5, Math.round(kg / 2.5) * 2.5);
}

export function toKg(v: number, units: 'metric' | 'imperial') {
  return units === 'imperial' ? Math.round(v * KG_PER_LB * 10) / 10 : v;
}

/** Weight step: small steps for light weights, bigger once heavier. */
export function weightStep(v: number, units: 'metric' | 'imperial') {
  if (units === 'imperial') return v < 20 ? 1 : v < 60 ? 2.5 : 5;
  return v < 10 ? 0.5 : v < 30 ? 1 : 2.5;
}

/** Every weight the wheel offers, in the same steps as weightStep, always including `current`. */
export function weightValues(units: 'metric' | 'imperial', current: number): number[] {
  const out: number[] = [];
  const max = units === 'imperial' ? 600 : 300;
  for (let v = 0; v <= max; v = Math.round((v + weightStep(v, units)) * 10) / 10) out.push(v);
  if (!out.includes(current)) {
    out.push(current);
    out.sort((a, b) => a - b);
  }
  return out;
}

/** Reps 1 to 50, or seconds 5 to 300 in 5s, always including `current`. */
export function repValues(measure: 'reps' | 'seconds', current: number): number[] {
  const out =
    measure === 'seconds'
      ? Array.from({ length: 60 }, (_, i) => (i + 1) * 5)
      : Array.from({ length: 50 }, (_, i) => i + 1);
  if (!out.includes(current) && current > 0) {
    out.push(current);
    out.sort((a, b) => a - b);
  }
  return out;
}

export function unitLabel(units: 'metric' | 'imperial') {
  return units === 'imperial' ? 'lb' : 'kg';
}
