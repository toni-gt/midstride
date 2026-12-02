// RevenueCat → Supabase. RevenueCat calls this on every subscription event (trial start, renewal,
// cancellation, expiry, billing issue, refund, transfer). We don't trust the event body for access:
// we re-read each affected member from RevenueCat's API and store the result.
//
// Setup (RevenueCat dashboard → Integrations → Webhooks):
//   URL:                  https://<project>.supabase.co/functions/v1/revenuecat-webhook
//   Authorization header: the same value as the REVENUECAT_WEBHOOK_AUTH secret
// Secrets (Supabase → Edge Functions → Secrets): REVENUECAT_SECRET_KEY, REVENUECAT_WEBHOOK_AUTH
import { admin, fetchAccess, isUserId, json, sameSecret, saveAccess } from '../_shared/revenuecat.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const expected = Deno.env.get('REVENUECAT_WEBHOOK_AUTH');
  const got = req.headers.get('Authorization') ?? '';
  if (!expected || !(sameSecret(got, expected) || sameSecret(got, `Bearer ${expected}`))) {
    return json({ error: 'unauthorized' }, 401);
  }

  let event: Record<string, unknown>;
  try {
    event = (await req.json())?.event ?? {};
  } catch {
    return json({ error: 'bad body' }, 400);
  }

  const ids = new Set<string>();
  for (const v of [event.app_user_id, event.original_app_user_id]) if (isUserId(v)) ids.add(v);
  for (const list of [event.aliases, event.transferred_from, event.transferred_to]) {
    if (Array.isArray(list)) for (const v of list) if (isUserId(v)) ids.add(v);
  }
  if (!ids.size) return json({ ok: true, updated: 0 }); // e.g. RevenueCat's test event

  const db = admin();
  let updated = 0;
  for (const id of ids) {
    const { data } = await db.from('subscriptions').select('user_id').eq('user_id', id).maybeSingle();
    if (!data) continue;
    try {
      await saveAccess(db, id, await fetchAccess(id));
      updated++;
    } catch (e) {
      // A 5xx makes RevenueCat retry the webhook later.
      console.error('sync failed', id, String(e));
      return json({ error: 'sync failed' }, 503);
    }
  }
  return json({ ok: true, updated });
});
