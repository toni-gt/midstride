import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { Answers, AnswerKey } from './steps';

// Answers are kept on the phone until she has an account, so nothing is lost
// if she closes the app or has to confirm her email first.
const STORAGE_KEY = 'midstride.onboarding.v1';
export const NAME_KEY = 'midstride.displayName';
export const PLAN_CHOICE_KEY = 'midstride.planChoice';
/** Email she asked to save her guest plan to; set until she confirms it. */
export const PENDING_EMAIL_KEY = 'midstride.pendingEmail';
/** Set once her email is confirmed, cleared when she has chosen a password. */
export const NEEDS_PASSWORD_KEY = 'midstride.needsPassword';

export function storeGet(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function storeSet(key: string, value: string | null) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch {
    // Storage unavailable: the flow still works in memory for this run.
  }
}

interface OnboardingState {
  answers: Answers;
  ready: boolean;
  setAnswer: (key: AnswerKey, value: string | string[] | undefined) => void;
  reset: () => void;
}

const Ctx = createContext<OnboardingState | null>(null);

function load(): Answers {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Answers) : {};
  } catch {
    return {};
  }
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [answers, setAnswers] = useState<Answers>(load);
  const ready = true; // answers load synchronously from on-device storage

  const persist = (next: Answers) => {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable in rare cases; answers still live in memory.
    }
  };

  const setAnswer = useCallback((key: AnswerKey, value: string | string[] | undefined) => {
    setAnswers((prev) => {
      const next = { ...prev, [key]: value };
      if (value === undefined) delete next[key];
      persist(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setAnswers({});
    try {
      globalThis.localStorage?.removeItem(STORAGE_KEY);
    } catch {}
  }, []);

  const value = useMemo(() => ({ answers, ready, setAnswer, reset }), [answers, ready, setAnswer, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOnboarding() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useOnboarding must be used inside OnboardingProvider');
  return ctx;
}
