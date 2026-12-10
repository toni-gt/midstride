import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { AppText } from '@/components/ui';
import { POLICY } from '@/content/privacy';
import { colors, space } from '@/theme';

// The version of the terms she agrees to: the "Last updated" date of the Terms of Use.
export const TERMS_VERSION = POLICY.updated;

/**
 * Small grey line on the Save your plan screen: continuing means she agrees.
 * Saving records when she agreed and which version (terms_accepted_at, terms_version).
 */
export function AgreeNote() {
  const router = useRouter();
  return (
    <AppText variant="small" color={colors.inkSoft} style={styles.note}>
      By continuing I agree to the{' '}
      <AppText variant="small" color={colors.inkSoft} style={styles.link} onPress={() => router.push('/terms')}>
        Terms of Use
      </AppText>{' '}
      and{' '}
      <AppText variant="small" color={colors.inkSoft} style={styles.link} onPress={() => router.push('/privacy')}>
        Privacy Policy
      </AppText>
    </AppText>
  );
}

const styles = StyleSheet.create({
  note: { textAlign: 'center', marginTop: space.md, opacity: 0.8 },
  link: { textDecorationLine: 'underline' },
});
