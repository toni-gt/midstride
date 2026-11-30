import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { colors, space } from '@/theme';

export default function Welcome() {
  const router = useRouter();
  return (
    <Screen
      footer={
        <>
          <Button label="Get started" onPress={() => router.push('/onboarding/0')} />
          <Button label="I already have an account" variant="quiet" onPress={() => router.push('/sign-in')} />
        </>
      }
    >
      <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: colors.salmon,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="title" color={colors.ink}>
            M
          </AppText>
        </View>
        <AppText variant="display" accessibilityRole="header">
          Get stronger, on your schedule, in your body.
        </AppText>
        <AppText color={colors.inkSoft}>
          Short strength sessions built for women in midlife. They adapt to menopause, GLP-1 medication, sore joints and
          shift work.
        </AppText>
        <Card tone="pink">
          <AppText variant="bodyStrong">Takes about 3 minutes</AppText>
          <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.xs }}>
            Answer a few questions and we’ll build your plan before you decide anything.
          </AppText>
        </Card>
      </View>
    </Screen>
  );
}
