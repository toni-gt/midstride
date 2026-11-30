import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { AppText, Button, OptionCard, ProgressBar, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { countedSteps, isAnswered, visibleSteps } from '@/onboarding/steps';
import { useOnboarding } from '@/onboarding/store';
import { colors, space } from '@/theme';

const MAX_FOCUS = 3;

export default function OnboardingStep() {
  const router = useRouter();
  const { step: stepParam = '0' } = useLocalSearchParams<{ step: string }>();
  const { answers, setAnswer, ready } = useOnboarding();
  const { session } = useAuth();

  const steps = visibleSteps(answers);
  const index = Math.max(0, Math.min(Number(stepParam) || 0, steps.length - 1));
  const step = steps[index];
  const total = countedSteps(answers).length;

  if (!ready) return null;
  if (!step) return <Redirect href="/welcome" />;

  const value = answers[step.key];
  const selected = Array.isArray(value) ? value : value ? [value] : [];

  const choose = (optValue: string, exclusive?: boolean) => {
    if (!step.multi) {
      setAnswer(step.key, optValue);
      return;
    }
    if (exclusive) {
      setAnswer(step.key, selected.includes(optValue) ? [] : [optValue]);
      return;
    }
    const withoutExclusive = selected.filter((v) => !step.options.find((o) => o.value === v)?.exclusive);
    if (withoutExclusive.includes(optValue)) {
      setAnswer(step.key, withoutExclusive.filter((v) => v !== optValue));
    } else if (step.key === 'focus' && withoutExclusive.length >= MAX_FOCUS) {
      return; // keep the cap gentle: ignore extra picks
    } else {
      setAnswer(step.key, [...withoutExclusive, optValue]);
    }
  };

  const goNext = () => {
    // Re-evaluate visibility with the latest answers (e.g. the GLP-1 dose question).
    const nextSteps = visibleSteps(answers);
    const nextIndex = nextSteps.findIndex((s) => s.key === step.key) + 1;
    if (nextIndex >= nextSteps.length) router.push(session ? '/building' : '/create-account');
    else router.push({ pathname: '/onboarding/[step]', params: { step: String(nextIndex) } });
  };

  const skip = () => {
    setAnswer(step.key, undefined);
    goNext();
  };

  return (
    <Screen
      footer={
        <>
          <Button label="Continue" onPress={goNext} disabled={!isAnswered(step, answers)} />
          {step.optional ? <Button label="Skip this question" variant="quiet" onPress={skip} /> : null}
        </>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg }}>
        <Button
          label="Back"
          variant="quiet"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
          style={{ paddingHorizontal: space.md }}
        />
        <View style={{ flex: 1 }}>
          <ProgressBar value={(index + 1) / total} />
        </View>
        <AppText variant="small" color={colors.inkSoft} accessibilityLabel={`Question ${index + 1} of ${total}`}>
          {index + 1}/{total}
        </AppText>
      </View>

      <AppText variant="title" accessibilityRole="header">
        {step.title}
      </AppText>
      {step.subtitle ? (
        <AppText color={colors.inkSoft} style={{ marginTop: space.sm }}>
          {step.subtitle}
        </AppText>
      ) : null}

      <View style={{ marginTop: space.lg }} accessibilityRole={step.multi ? undefined : 'radiogroup'}>
        {step.options.map((o) => (
          <OptionCard
            key={o.value}
            label={o.label}
            description={o.description}
            multi={step.multi}
            selected={selected.includes(o.value)}
            onPress={() => choose(o.value, o.exclusive)}
          />
        ))}
      </View>
    </Screen>
  );
}
