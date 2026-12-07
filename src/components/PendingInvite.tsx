import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { getPendingCode, joinCircle, setPendingCode } from '@/lib/engagement';

/**
 * A friend's code she typed on the paywall (or opened from an invite link) before she was a member:
 * once her membership is active, join that circle and show it. Joining is what links her to the
 * friend for the 2-extra-months reward.
 */
export function PendingInvite() {
  const { session } = useAuth();
  const { status } = useAccess();
  const router = useRouter();
  const tried = useRef(false);

  useEffect(() => {
    if (!session || status !== 'active' || tried.current) return;
    const code = getPendingCode();
    if (!code) return;
    tried.current = true;
    joinCircle(code)
      .then((c) => {
        setPendingCode(null);
        router.push(`/circle/${c.id}`);
      })
      .catch((e) => {
        // A wrong or full code won't get better by retrying; anything else (offline) waits for next launch.
        const hint = (e as { hint?: string })?.hint;
        if (hint === 'bad_code' || hint === 'circle_full' || hint === 'too_many_circles') setPendingCode(null);
      });
  }, [session, status, router]);

  return null;
}
