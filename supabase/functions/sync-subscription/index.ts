// The app calls this right after a purchase or restore (and on open), so access starts without
// waiting for the webhook. It only ever updates the signed-in member's own row, and it always asks
// RevenueCat itself: nothing the phone sends can grant access.
import { admin, fetchAccess, json, saveAccess } from '../_shared/revenuecat.ts';

const MIN_GAP_MS = 10_000; // calls closer together than this reuse the last answer

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const db = admin();
  const { data: auth, error } = await db.auth.getUser(token);
  if (error || !auth?.user) return withCors(json({ error: 'unauthorized' }, 401));
  const userId = auth.user.id;

  const { data: row } = await db.from('subscriptions').select('synced_at').eq('user_id', userId).maybeSingle();
  if (!row) return withCors(json({ error: 'no member' }, 404));
  const fresh = row.synced_at && Date.now() - Date.parse(row.synced_at) < MIN_GAP_MS;
  if (!fresh) {
    try {
      await saveAccess(db, userId, await fetchAccess(userId));
    } catch (e) {
      console.error('sync failed', userId, String(e));
      return withCors(json({ error: 'sync failed' }, 503));
    }
  }
  return withCors(json({ ok: true }));
});

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
function withCors(res: Response) {
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}
