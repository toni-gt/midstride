import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import Purchases from 'react-native-purchases';
import { useAuth } from './auth';
import { configureBilling, STORE_BILLING } from './billing';
import { supabase } from './supabase';

// Whether she may use the app right now: an active subscription or free trial (or a staff pass).
// The answer always comes from our server, using the server's clock. If the server can't be
// reached, the app stays locked ("error"): there is no offline allowance.

export type AccessStatus = 'loading' | 'active' | 'inactive' | 'error';

interface AccessState {
  status: AccessStatus;
  until: string | null;
  periodType: string | null;
  comped: boolean;
  /** Re-check now. `sync` asks RevenueCat first (after a purchase or restore). Returns the new status. */
  refresh: (opts?: { sync?: boolean }) => Promise<AccessStatus>;
}

const Ctx = createContext<AccessState>({
  status: 'loading',
  until: null,
  periodType: null,
  comped: false,
  refresh: async () => 'loading',
});

const RECHECK_MS = 10 * 60 * 1000;

export function AccessProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  // Each answer is tagged with the member it belongs to, so a sign-out or account switch never
  // shows the previous member's access.
  const [state, setState] = useState<Omit<AccessState, 'refresh'> & { forUser: string | null }>({
    status: 'loading',
    until: null,
    periodType: null,
    comped: false,
    forUser: null,
  });
  const latest = useRef(0);

  const refresh = useCallback(
    async (opts?: { sync?: boolean }): Promise<AccessStatus> => {
      if (!userId) return 'inactive';
      const call = ++latest.current;
      if (STORE_BILLING) {
        try {
          await configureBilling(userId);
        } catch {
          // RevenueCat setup problems don't change what the server says
        }
        // Ask RevenueCat (server to server) so a new purchase counts without waiting for the webhook.
        // Best effort: the answer that matters is my_access below.
        if (opts?.sync !== false) await supabase.functions.invoke('sync-subscription').catch(() => null);
      }
      const { data, error } = await supabase.rpc('my_access');
      if (call !== latest.current) return 'loading'; // a newer check is running
      if (error || !data) {
        setState({ status: 'error', until: null, periodType: null, comped: false, forUser: userId });
        return 'error';
      }
      const a = data as { active: boolean; until: string | null; period_type: string | null; comped: boolean };
      const status: AccessStatus = a.active ? 'active' : 'inactive';
      setState({ status, until: a.until, periodType: a.period_type, comped: a.comped, forUser: userId });
      return status;
    },
    [userId],
  );

  // On sign-in / sign-out
  useEffect(() => {
    if (!userId) return;
    const t = setTimeout(() => refresh(), 0);
    return () => clearTimeout(t);
  }, [userId, refresh]);

  const current: Omit<AccessState, 'refresh'> = !userId
    ? { status: 'inactive', until: null, periodType: null, comped: false }
    : state.forUser !== userId
      ? { status: 'loading', until: null, periodType: null, comped: false }
      : { status: state.status, until: state.until, periodType: state.periodType, comped: state.comped };

  // Whenever the app comes back to the screen, and every 10 minutes while it's open
  useEffect(() => {
    if (!userId) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh({ sync: false });
    }, RECHECK_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [userId, refresh]);

  // Lock the moment access ends while she's using the app
  useEffect(() => {
    if (current.status !== 'active' || !current.until || current.until === 'infinity') return;
    const ms = Date.parse(current.until) - Date.now();
    if (!Number.isFinite(ms) || ms > 2 ** 31 - 1) return;
    const t = setTimeout(() => refresh(), Math.max(ms + 2000, 0));
    return () => clearTimeout(t);
  }, [current.status, current.until, refresh]);

  // RevenueCat tells us when the store reports a change (renewal, cancellation, refund)
  useEffect(() => {
    if (!userId || !STORE_BILLING) return;
    let added = false;
    let gone = false;
    const listener = () => {
      refresh();
    };
    configureBilling(userId)
      .then(() => {
        if (gone) return;
        Purchases.addCustomerInfoUpdateListener(listener);
        added = true;
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (added) Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }, [userId, refresh]);

  return <Ctx.Provider value={{ ...current, refresh }}>{children}</Ctx.Provider>;
}

export const useAccess = () => useContext(Ctx);

/**
 * Screens she can see without a subscription: welcome and onboarding, her plan preview, the
 * paywall, signing in or saving her account, privacy, feedback, and account deletion / sign out.
 * Everything else needs an active subscription or trial.
 */
export function isOpenRoute(segments: string[]): boolean {
  const [first, second] = segments;
  if (!first) return true; // the gate at "/"
  if (OPEN.has(first)) return true;
  if (first === 'prefs') return second === 'account' || second === 'feedback';
  return false;
}

const OPEN = new Set([
  'welcome',
  'onboarding',
  'building',
  'your-plan',
  'plan-overview',
  'paywall',
  'sign-in',
  'forgot-password',
  'create-account',
  'check-email',
  'set-password',
  'privacy',
  'terms',
  'delete-account',
]);
