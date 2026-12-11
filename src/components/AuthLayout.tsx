import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wordmark } from '@/components/Logo';
import { colors, space } from '@/theme';

const hero = require('../../assets/hero.jpg');

/**
 * Sign-in style screen: the welcome photo as a band across the top (under the status bar),
 * fading into the page, with the form below and buttons pinned at the bottom.
 * The buttons stay put when the keyboard opens (it covers them); the form scrolls above it.
 */
export function AuthLayout({ children, footer, photo = true }: { children: ReactNode; footer?: ReactNode; photo?: boolean }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const h = photo ? Math.round(Math.min(330, height * 0.36)) : insets.top + 72;
  return (
    <View style={styles.screen}>
      {/* Only the form moves out of the keyboard's way; the footer buttons stay where they are. */}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
          <View style={{ height: h }}>
            {photo ? (
              <>
                <Image
                  source={hero}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  contentPosition="top"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
                <LinearGradient
                  colors={['rgba(28,18,16,0.1)', 'rgba(28,18,16,0.5)', colors.blush]}
                  locations={[0, 0.55, 1]}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
              </>
            ) : null}
            <View style={[styles.pill, { top: insets.top + space.sm }]}>
              <Wordmark height={22} />
            </View>
          </View>
          <View style={styles.body}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
      {footer ? (
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          {footer}
        </SafeAreaView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.blush },
  flex: { flex: 1 },
  body: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: space.lg, marginTop: -space.lg },
  footer: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, gap: space.sm },
  pill: {
    position: 'absolute',
    left: space.lg,
    backgroundColor: 'rgba(28,18,16,0.75)',
    borderRadius: 999,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
});
