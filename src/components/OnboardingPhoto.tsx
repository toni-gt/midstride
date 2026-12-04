import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { onboardingPhoto } from '@/content/demos';
import { colors } from '@/theme';

const hero = require('../../assets/hero.jpg');

/**
 * The gym photo behind an onboarding screen: it fills the top of the screen and fades into the
 * page, so the question and answers stay easy to read. Decorative. Screens without their own
 * photo show the welcome photo. While a photo downloads, the welcome photo shows in its place.
 */
export function OnboardingBackdrop({ scene }: { scene: string }) {
  const uri = onboardingPhoto(scene);
  const { height } = useWindowDimensions();
  const h = Math.round(height * 0.62);
  return (
    <View style={[styles.wrap, { height: h }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Image
        source={uri ? { uri } : hero}
        placeholder={hero}
        placeholderContentFit="cover"
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        cachePolicy="memory-disk"
        transition={250}
      />
      <LinearGradient
        colors={['rgba(255,244,241,0.1)', 'rgba(255,244,241,0.5)', 'rgba(255,244,241,0.9)', colors.blush]}
        locations={[0, 0.3, 0.48, 0.66]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** Space at the top of an onboarding screen so the photo shows above the question. */
export function useBackdropSpace() {
  const { height } = useWindowDimensions();
  return Math.round(Math.min(Math.max(height * 0.17, 90), 170));
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', backgroundColor: colors.pinkSoft },
});
