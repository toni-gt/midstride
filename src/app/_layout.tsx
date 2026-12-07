import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccessGuard } from '@/components/AccessGuard';
import { PendingInvite } from '@/components/PendingInvite';
import { PushBridge } from '@/components/PushBridge';
import { AccessProvider } from '@/lib/access';
import { AuthProvider } from '@/lib/auth';
import { OnboardingProvider } from '@/onboarding/store';
import { SessionProvider } from '@/workout/session';
import { colors } from '@/theme';
import { wrapRoot } from '@/lib/sentry';

function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AccessProvider>
        <OnboardingProvider>
          <SessionProvider>
          <StatusBar style="dark" />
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
          </SessionProvider>
        </OnboardingProvider>
        </AccessProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

export default wrapRoot(RootLayout);
