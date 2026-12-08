import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { StreakCard } from '@/components/StreakCard';
import { Button } from '@/components/ui';
import type { StreakInfo } from '@/lib/engagement';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/theme';

// How long she has to be away before the streak greets her again.
const AWAY_MS = 30 * 60 * 1000;

/**
 * Her streak, shown once when she opens the app (and again when she comes back after a while).
 * The full card with promises and pauses lives in the Progress tab.
 */
export function StreakPopup() {
  const router = useRouter();
  const [streak, setStreak] = useState<StreakInfo | null>(null);
  const [visible, setVisible] = useState(false);
  const leftAt = useRef<number | null>(null);

  const show = useCallback(async () => {
    try {
      const { data } = await supabase.rpc('my_streak');
      const s = data as StreakInfo | null;
      if (s && typeof s.weeks === 'number') {
        setStreak(s);
        setVisible(true);
      }
    } catch {
      // No streak to show: she just lands in the app.
    }
  }, []);

  useEffect(() => {
    // A moment after she opens the app, so the screen underneath is there first.
    const first = setTimeout(show, 600);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (leftAt.current !== null && Date.now() - leftAt.current >= AWAY_MS) show();
        leftAt.current = null;
      } else if (leftAt.current === null) {
        leftAt.current = Date.now();
      }
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [show]);

  if (!streak) return null;
  const close = () => setVisible(false);
  const canPromise = !streak.promised && !streak.week_complete && !streak.paused;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        <View style={styles.box}>
          <StreakCard streak={streak} />
          <View style={{ gap: space.sm, marginTop: space.md }}>
            {canPromise ? (
              <Button
                label="Make this week’s promise"
                onPress={() => {
                  close();
                  // Let the pop-up finish closing before the promise sheet slides up.
                  setTimeout(() => router.push({ pathname: '/progress', params: { promise: String(Date.now()) } }), 350);
                }}
              />
            ) : null}
            <Button label="Let’s go" variant={canPromise ? 'secondary' : 'primary'} onPress={close} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: 'rgba(59,37,34,0.45)', justifyContent: 'center', padding: space.lg },
  box: { backgroundColor: colors.blush, borderRadius: 28, padding: space.md },
});
