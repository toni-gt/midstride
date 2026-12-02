import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wordmark } from '@/components/Logo';
import { AppText, Button } from '@/components/ui';
import { colors, radius, space } from '@/theme';

const hero = require('../../assets/hero.jpg');

export default function Welcome() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Photo fills the top ~60% of the screen so the women show at least to the thighs.
  // The buttons are pinned at the bottom, so they never scroll away.
  const heroHeight = Math.round(Math.min(Math.max(height * (height < 780 ? 0.6 : 0.62), 320), 600));

  return (
    <View style={styles.screen}>
      <ScrollView bounces={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={[styles.heroWrap, { height: heroHeight }]}>
          <Image
            source={hero}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition="top"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            transition={200}
          />
          <LinearGradient
            colors={['rgba(255,244,241,0)', colors.blush]}
            locations={[0.8, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={[styles.brandPill, { top: insets.top + space.sm }]}>
            <Wordmark height={26} />
          </View>
        </View>

        <View style={styles.body}>
          <AppText variant="display" accessibilityRole="header">
            Your confidence.{'\n'}Back in 90 days.
          </AppText>
          <AppText color={colors.inkSoft}>
            Strength training made for plus-size women: moves that fit your body, joint-friendly options and short
            sessions that grow with you.
          </AppText>
          <View style={styles.note}>
            <AppText variant="small" color={colors.ink}>
              <AppText variant="small" style={{ fontWeight: '600' }}>
                Takes about 3 minutes.
              </AppText>{' '}
              We’ll build your plan before you decide anything.
            </AppText>
          </View>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <Button label="Get started" onPress={() => router.push('/onboarding/0')} />
        <Button label="I already have an account" variant="quiet" onPress={() => router.push('/sign-in')} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.blush },
  // On tablets and desktop the photo stays phone-width instead of zooming into her face.
  heroWrap: { width: '100%', maxWidth: 560, alignSelf: 'center', overflow: 'hidden' },
  brandPill: {
    position: 'absolute',
    left: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  body: { paddingHorizontal: space.lg, paddingTop: space.xs, gap: space.md, maxWidth: 560, width: '100%', alignSelf: 'center' },
  note: {
    backgroundColor: colors.pinkSoft,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 4,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.xs,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
});
