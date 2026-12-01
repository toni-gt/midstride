import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { onboardingPhoto } from '@/content/demos';
import { colors, radius, space } from '@/theme';

/** The welcome-screen model, in the gym, at the top of an onboarding screen. Decorative. */
export function OnboardingPhoto({ scene }: { scene: string }) {
  const uri = onboardingPhoto(scene);
  const { height } = useWindowDimensions();
  if (!uri) return null;
  // Shorter on small phones so the question and answers still fit.
  const h = Math.round(Math.min(Math.max(height * 0.24, 140), 230));
  return (
    <View
      style={[styles.frame, { height: h }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" transition={200} />
      <LinearGradient
        colors={['rgba(255,244,241,0)', 'rgba(255,244,241,0.55)']}
        locations={[0.6, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.pinkSoft,
    marginBottom: space.lg,
  },
});
