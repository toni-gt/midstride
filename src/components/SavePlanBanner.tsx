import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { PENDING_EMAIL_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors, radius, space } from '@/theme';

const HIDE_KEY = 'savePlanBannerHiddenUntil';
const HIDE_DAYS = 3;

/**
 * For guests only: her plan lives on this phone until she saves it to an email.
 * A small, warm reminder at the top of My Plan. "Not now" hides it for a few days.
 */
export function SavePlanBanner() {
  const router = useRouter();
  const { session } = useAuth();
  const [hidden, setHidden] = useState(() => Number(storeGet(HIDE_KEY) ?? 0) > Date.now());
  if (!session?.user.is_anonymous || hidden) return null;

  const pending = storeGet(PENDING_EMAIL_KEY);
  const go = () => router.push('/create-account' as Href);
  const later = () => {
    storeSet(HIDE_KEY, String(Date.now() + HIDE_DAYS * 86400000));
    setHidden(true);
  };

  return (
    <View style={styles.box} accessibilityRole="summary">
      <View style={styles.icon}>
        <Ionicons name="cloud-upload-outline" size={22} color={colors.salmonDeep} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{pending ? 'Finish saving your plan' : 'Your plan isn’t saved yet'}</AppText>
        <AppText variant="small" color={colors.inkSoft}>
          {pending
            ? `Enter the code we sent to ${pending} so you never lose your progress.`
            : 'Add your email so you can sign in on any phone and never lose your progress.'}
        </AppText>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={go} hitSlop={6} style={styles.primary}>
            <AppText variant="small" color={colors.white} style={{ fontWeight: '800' }}>
              {pending ? 'Enter my code' : 'Save my plan'}
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={later} hitSlop={6} style={styles.quiet}>
            <AppText variant="small" color={colors.inkSoft}>
              Not now
            </AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.pinkSoft,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.salmonDeep,
    padding: space.md,
    marginBottom: space.md,
  },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  primary: { backgroundColor: colors.salmonDeep, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 8 },
  quiet: { paddingVertical: 8 },
});
