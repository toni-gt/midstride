import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { OnboardingPhoto } from '@/components/OnboardingPhoto';
import { AppText, Button, Chip, OptionCard, ProgressBar, Screen } from '@/components/ui';
import { countedSteps, isAnswered, visibleSteps } from '@/onboarding/steps';
import { useOnboarding } from '@/onboarding/store';
import { colors, space } from '@/theme';

export default function OnboardingStep() {
  const router = useRouter();
  const { step: stepParam = '0' } = useLocalSearchParams<{ step: string }>();
  const { answers, setAnswer, ready } = useOnboarding();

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
    } else {
      setAnswer(step.key, [...withoutExclusive, optValue]);
    }
  };

  const goNext = () => {
    const nextSteps = visibleSteps(answers);
    const nextIndex = nextSteps.findIndex((s) => s.key === step.key) + 1;
    // Last question: build the plan straight away (a guest account is created if needed).
    if (nextIndex >= nextSteps.length) router.push('/building');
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

      <OnboardingPhoto scene={step.key} />

      <AppText variant="title" accessibilityRole="header">
        {step.title}
      </AppText>
      {step.subtitle ? (
        <AppText color={colors.inkSoft} style={{ marginTop: space.sm }}>
          {step.subtitle}
        </AppText>
      ) : null}

      {step.sections ? (
        <View style={{ marginTop: space.lg, gap: space.lg }}>
          {step.sections.map((sec) => (
            <View key={sec.key} accessibilityRole="radiogroup" accessibilityLabel={sec.label}>
              <AppText variant="heading" style={{ marginBottom: space.sm }}>
                {sec.label}
              </AppText>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {sec.options.map((o) => (
                  <View key={o.value} style={{ flex: 1 }}>
                    <Chip
                      label={o.label}
                      accessibilityLabel={o.description}
                      selected={answers[sec.key] === o.value}
                      onPress={() => setAnswer(sec.key, o.value)}
                      big
                    />
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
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
