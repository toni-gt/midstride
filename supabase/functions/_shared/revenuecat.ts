// Shared by revenuecat-webhook and sync-subscription.
// RevenueCat is the source of truth: we never trust what the phone says about a purchase,
// we ask RevenueCat's server with our secret key and copy the answer into `subscriptions`.
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const ENTITLEMENT = 'premium';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUserId(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

export function admin(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
}

type RcEntitlement = { expires_date: string | null; grace_period_expires_date?: string | null; product_identifier: string };
type RcSubscription = {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  period_type?: string;
  store?: string;
  is_sandbox?: boolean;
  unsubscribe_detected_at?: string | null;
  billing_issues_detected_at?: string | null;
  refunded_at?: string | null;
};

export interface AccessRow {
  access_until: string | null;
  period_type: string | null;
  product_id: string | null;
  store: string | null;
  is_sandbox: boolean | null;
  status: string;
  plan: 'free' | 'premium';
  renews_at: string | null;
}

const later = (a: string | null | undefined, b: string | null | undefined) =>
  !a ? b ?? null : !b ? a : Date.parse(a) >= Date.parse(b) ? a : b;

/** Reads her RevenueCat record and turns it into the row we store. Throws if RevenueCat can't be reached. */
export async function fetchAccess(userId: string): Promise<AccessRow> {
  const key = Deno.env.get('REVENUECAT_SECRET_KEY');
  if (!key) throw new Error('REVENUECAT_SECRET_KEY is not set');
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
  const body = await res.json();
  const ent: RcEntitlement | undefined = body?.subscriber?.entitlements?.[ENTITLEMENT];
  const none: AccessRow = {
    access_until: null, period_type: null, product_id: null, store: null,
    is_sandbox: null, status: 'none', plan: 'free', renews_at: null,
  };
  if (!ent) return none;

  const sub: RcSubscription | undefined = body?.subscriber?.subscriptions?.[ent.product_identifier];
  // A null expiry means a lifetime or promotional grant with no end.
  const until = ent.expires_date === null ? 'infinity' : later(ent.expires_date, ent.grace_period_expires_date);
  const active = until === 'infinity' || (!!until && Date.parse(until) > Date.now());
  const periodType = sub?.period_type ?? null;
  const status = !active
    ? 'expired'
    : sub?.billing_issues_detected_at
      ? 'billing_issue'
      : sub?.unsubscribe_detected_at
        ? 'cancelled' // still active until the end of the period
        : periodType === 'trial'
          ? 'trialing'
          : 'active';
  return {
    access_until: until,
    period_type: periodType,
    product_id: ent.product_identifier,
    store: sub?.store ?? null,
    is_sandbox: sub?.is_sandbox ?? null,
    status,
    plan: active ? 'premium' : 'free',
    renews_at: active && !sub?.unsubscribe_detected_at && until !== 'infinity' ? until : null,
  };
}

/** Writes her access into `subscriptions`. Only updates members that exist. */
export async function saveAccess(db: SupabaseClient, userId: string, row: AccessRow) {
  const { error } = await db
    .from('subscriptions')
    .update({ ...row, rc_customer_id: userId, synced_at: new Date().toISOString() })
    .eq('user_id', userId);
  if (error) throw error;
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Constant-time comparison for the webhook secret. */
export function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
