import { Session } from '@supabase/supabase-js';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { setSentryUser } from './sentry';
import { supabase } from './supabase';

interface AuthState {
  session: Session | null;
  loading: boolean;
}

const Ctx = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, loading: false });
      setSentryUser(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Matches the Supabase Auth rule: at least 8 characters, with letters and digits. */
export const passwordOk = (p: string) => p.length >= 8 && /[a-z]/i.test(p) && /\d/.test(p);
export const PASSWORD_LABEL = 'Password (8+ characters, a letter and a number)';

/** Friendly wording for the auth errors people actually hit. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match. Please try again.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for our message.';
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('already exists'))
    return 'An account with this email already exists. Tap “I already have an account” to sign in.';
  if (m.includes('rate limit')) return 'Too many emails sent in a short time. Please wait a few minutes and try again.';
  if (m.includes('token') && (m.includes('expired') || m.includes('invalid')))
    return 'That code didn’t work or has expired. Check the newest email, or send a new code.';
  if (m.includes('same password') || m.includes('should be different')) return 'Please choose a different password.';
  if (m.includes('password')) return 'Please use at least 8 characters, with at least one letter and one number.';
  if (m.includes('network') || m.includes('fetch')) return 'We could not reach the server. Check your connection and try again.';
  return message;
}
