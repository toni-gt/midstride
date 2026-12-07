// Gives queued invite rewards (referral_rewards rows with status 'pending'): 2 extra months each for a
// member and the friend she invited, once the friend is a paying yearly member.
//
//  - Paying through Google Play (not in a trial): RevenueCat "defer" moves her next renewal 60 days
//    later, so Google really doesn't charge her for those months.
//  - Anything else (trial, test store, App Store for now, no subscription): 60 days are added to her
//    access on our side (comp_until).
//
// Called by the database (pg_net) right after it queues a reward. It takes no input and only works on
// rows the database queued, so calling it again is harmless.
import { admin, fetchAccess, json, saveAccess } from '../_shared/revenuecat.ts';

const DAY = 86_400_000;

Deno.serve(async () => {
  const db = admin();
  // Claim pending rows so two runs never give the same reward twice.
  const { data: rows, error } = await db
    .from('referral_rewards')
    .update({ status: 'working' })
    .eq('status', 'pending')
    .select('id, user_id, days');
  if (error) return json({ error: error.message }, 500);

  const results: unknown[] = [];
  for (const r of rows ?? []) {
    try {
      const outcome = await give(db, r.user_id as string, r.days as number);
      await db.from('referral_rewards').update({ status: outcome.status, detail: outcome.detail, done_at: new Date().toISOString() }).eq('id', r.id);
      results.push({ id: r.id, ...outcome });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db.from('referral_rewards').update({ status: 'failed', detail: msg.slice(0, 500) }).eq('id', r.id);
      results.push({ id: r.id, status: 'failed', detail: msg });
    }
  }
  return json({ processed: results.length, results });
});

async function give(db: ReturnType<typeof admin>, userId: string, days: number) {
  const access = await fetchAccess(userId).catch(() => null);
  const playPaid =
    access?.store === 'play_store' &&
    access.period_type === 'normal' &&
    access.status !== 'expired' &&
    !!access.product_id &&
    !!access.access_until &&
    access.access_until !== 'infinity';

  if (playPaid) {
    const subscriptionId = access!.product_id!.split(':')[0];
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}/subscriptions/${encodeURIComponent(subscriptionId)}/defer`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${Deno.env.get('REVENUECAT_SECRET_KEY')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ extend_by_days: days }),
      },
    );
    if (res.ok) {
      // Copy the new renewal date in right away (RevenueCat's webhook would too, a little later).
      const fresh = await fetchAccess(userId).catch(() => null);
      if (fresh) await saveAccess(db, userId, fresh);
      return { status: 'deferred', detail: `Google Play renewal moved ${days} days later (${subscriptionId})` };
    }
    const text = await res.text();
    // Fall through to comp time so she still gets her months, and keep the reason.
    const comp = await addComp(db, userId, days, access?.access_until ?? null);
    return { status: 'comped', detail: `Defer failed (${res.status}: ${text.slice(0, 200)}); added ${days} days until ${comp}` };
  }

  const comp = await addComp(db, userId, days, access?.access_until ?? null);
  return { status: 'comped', detail: `${days} days added until ${comp} (store: ${access?.store ?? 'none'})` };
}

/** Adds the days after whatever access she already has, so they never overlap time she paid for. */
async function addComp(db: ReturnType<typeof admin>, userId: string, days: number, accessUntil: string | null) {
  const { data } = await db.from('subscriptions').select('comp_until').eq('user_id', userId).maybeSingle();
  const now = Date.now();
  const paidEnd = accessUntil && accessUntil !== 'infinity' ? Date.parse(accessUntil) : 0;
  const compEnd = data?.comp_until ? Date.parse(data.comp_until as string) : 0;
  const until = new Date(Math.max(now, paidEnd, compEnd) + days * DAY).toISOString();
  const { error } = await db.from('subscriptions').upsert({ user_id: userId, comp_until: until }, { onConflict: 'user_id' });
  if (error) throw error;
  return until;
}
