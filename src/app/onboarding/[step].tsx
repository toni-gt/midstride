import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { OnboardingBackdrop, useBackdropSpace } from '@/components/OnboardingPhoto';
import { AppText, Button, OptionCard, ProgressBar, Screen } from '@/components/ui';
import { WheelPicker } from '@/components/WheelPicker';
import { countedSteps, isAnswered, visibleSteps } from '@/onboarding/steps';
import { useOnboarding } from '@/onboarding/store';
import { colors, space } from '@/theme';

export default function OnboardingStep() {
  const router = useRouter();
  const { step: stepParam = '0' } = useLocalSearchParams<{ step: string }>();
  const { answers, setAnswer, ready } = useOnboarding();
  const photoSpace = useBackdropSpace();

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
      const next = [...withoutExclusive, optValue];
      setAnswer(step.key, step.max ? next.slice(-step.max) : next);
    }
  };

  const goNext = () => {
    // A wheel she didn't touch still shows a value: save it as her answer.
    for (const sec of step.sections ?? []) if (!answers[sec.key]) setAnswer(sec.key, sec.defaultValue);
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
      background={<OnboardingBackdrop scene={step.key} />}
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
          style={{ paddingHorizontal: space.md, minHeight: 40, backgroundColor: 'rgba(255,255,255,0.88)' }}
        />
        <View style={{ flex: 1 }}>
          <ProgressBar value={(index + 1) / total} />
        </View>
        <AppText variant="small" color={colors.inkSoft} accessibilityLabel={`Question ${index + 1} of ${total}`}>
          {index + 1}/{total}
        </AppText>
      </View>

      <View style={{ height: photoSpace }} />

      <AppText variant="title" accessibilityRole="header">
        {step.title}
      </AppText>
      {step.subtitle ? (
        <AppText color={colors.inkSoft} style={{ marginTop: space.sm }}>
          {step.subtitle}
        </AppText>
      ) : null}

      {step.sections ? (
        <View style={{ marginTop: space.lg, flexDirection: 'row', gap: space.md }}>
          {step.sections.map((sec) => {
            const current = (answers[sec.key] as string | undefined) ?? sec.defaultValue;
            return (
              <View key={sec.key} style={{ flex: 1 }}>
                <AppText variant="bodyStrong" style={{ textAlign: 'center', marginBottom: space.xs }}>
                  {sec.label}
                </AppText>
                <WheelPicker
                  label={sec.label}
                  values={sec.options.map((o) => o.value)}
                  value={current}
                  unit={sec.unit}
                  format={sec.format}
                  onChange={(v) => setAnswer(sec.key, v)}
                />
              </View>
            );
          })}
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
