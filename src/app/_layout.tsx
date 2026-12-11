import { Fraunces_800ExtraBold, Fraunces_800ExtraBold_Italic, useFonts } from '@expo-google-fonts/fraunces';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccessGuard } from '@/components/AccessGuard';
import { CelebrationToast } from '@/components/CelebrationToast';
import { PendingInvite } from '@/components/PendingInvite';
import { PushBridge } from '@/components/PushBridge';
import { AccessProvider } from '@/lib/access';
import { AuthProvider } from '@/lib/auth';
import { OnboardingProvider } from '@/onboarding/store';
import { SessionProvider } from '@/workout/session';
import { colors } from '@/theme';
import { wrapRoot } from '@/lib/sentry';

function RootLayout() {
  // Serif headings from the landing page. Screens render right away; headings switch to the serif once it loads.
  useFonts({ Fraunces_800ExtraBold, Fraunces_800ExtraBold_Italic });
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AccessProvider>
        <OnboardingProvider>
          <SessionProvider>
          <StatusBar style="light" />
          <PushBridge />
          <PendingInvite />
          <AccessGuard>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.blush },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
            <Stack.Screen name="plan-overview" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="session/player" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
            <Stack.Screen name="session/finish" options={{ gestureEnabled: false, animation: 'fade' }} />
          </Stack>
          </AccessGuard>
          <CelebrationToast />
          </SessionProvider>
        </OnboardingProvider>
        </AccessProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

export default wrapRoot(RootLayout);
