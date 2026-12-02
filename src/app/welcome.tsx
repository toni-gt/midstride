import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Wordmark } from '@/components/Logo';
import { AppText, Button } from '@/components/ui';
import { onboardingPhoto } from '@/content/demos';
import { colors, radius, space } from '@/theme';

const hero = require('../../assets/hero.jpg');
const ONBOARDING_SCENES = ['goal', 'experience', 'joints', 'equipment', 'safety', 'building', 'ready'];

// One screen, no scrolling: the photo fills the screen and the words sit on a soft fade at the bottom.
export default function Welcome() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const compact = height < 700;

  // Fetch the onboarding photos now, so each question opens with its picture already there.
  useEffect(() => {
    const urls = ONBOARDING_SCENES.map(onboardingPhoto).filter((u): u is string => !!u);
    Image.prefetch(urls, 'memory-disk').catch(() => {});
  }, []);

  return (
    <View style={styles.screen}>
      <Image
        source={hero}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <LinearGradient
        colors={['rgba(255,244,241,0)', 'rgba(255,244,241,0.85)', colors.blush]}
        locations={[compact ? 0.3 : 0.42, compact ? 0.5 : 0.6, compact ? 0.62 : 0.72]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
        <View style={styles.brandPill}>
          <Wordmark height={26} />
        </View>

        <View style={styles.bottom}>
          <AppText variant="display" accessibilityRole="header">
            Your confidence.{'\n'}Back in 90 days.
          </AppText>
          <AppText color={colors.ink}>
            Strength training made for plus-size women: moves that fit your body, joint-friendly options and sessions
            that grow with you.
          </AppText>
          {compact ? null : (
            <View style={styles.note}>
              <AppText variant="small" color={colors.ink}>
                <AppText variant="small" style={{ fontWeight: '600' }}>
                  Takes about 3 minutes.
                </AppText>{' '}
                We’ll build your plan before you decide anything.
              </AppText>
            </View>
          )}
          <View style={{ gap: space.xs, marginTop: space.xs }}>
            <Button label="Get started" chevron caps onPress={() => router.push('/onboarding/0')} />
            <Button label="I already have an account" variant="quiet" onPress={() => router.push('/sign-in')} />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.blush },
  safe: { flex: 1, justifyContent: 'space-between' },
  brandPill: {
    alignSelf: 'flex-start',
    marginLeft: space.md,
    marginTop: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  bottom: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.sm, maxWidth: 560, width: '100%', alignSelf: 'center' },
  note: {
    backgroundColor: 'rgba(253,226,222,0.9)',
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
  },
});
