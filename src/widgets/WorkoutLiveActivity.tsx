import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { activityBackgroundTint, bold, font, foregroundStyle, monospacedDigit, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';
import type { IslandProps } from './types';

// iPhone: the Dynamic Island and Lock Screen card while a workout is in progress.
// Compiled to SwiftUI at build time: no hooks, no outside variables, only @expo/ui components.
// Lock Screen card: the brand's salmon pink with dark text. Dynamic Island: dark, as the system draws it.
function WorkoutLiveActivity(props: IslandProps) {
  'widget';
  const resting = props.resting && props.restEndsAt != null && props.restStartAt != null;
  // Dynamic Island clock (on black)
  const clock = resting ? (
    <Text
      timerInterval={{ lower: new Date(props.restStartAt as number), upper: new Date(props.restEndsAt as number) }}
      modifiers={[monospacedDigit(), bold(), foregroundStyle('#F4907D')]}
    />
  ) : (
    <Text date={new Date(props.startedAt)} dateStyle="timer" modifiers={[monospacedDigit(), foregroundStyle('#FFFFFF')]} />
  );
  // Lock Screen clock (on salmon pink)
  const bannerClock = resting ? (
    <Text
      timerInterval={{ lower: new Date(props.restStartAt as number), upper: new Date(props.restEndsAt as number) }}
      modifiers={[monospacedDigit(), bold(), foregroundStyle('#241512')]}
    />
  ) : (
    <Text date={new Date(props.startedAt)} dateStyle="timer" modifiers={[monospacedDigit(), bold(), foregroundStyle('#241512')]} />
  );
  return {
    banner: (
      <VStack alignment="leading" modifiers={[padding({ all: 14 }), activityBackgroundTint('#F0A593')]}>
        <HStack>
          <Text modifiers={[bold(), foregroundStyle('#7A2E1D')]}>Allbody+</Text>
          <Spacer />
          <Text modifiers={[font({ size: 13 }), foregroundStyle('#5A2E25')]}>{resting ? 'Rest' : props.title}</Text>
          {bannerClock}
        </HStack>
        <Text modifiers={[font({ size: 20 }), bold(), foregroundStyle('#241512')]}>{props.exercise}</Text>
        <Text modifiers={[font({ size: 14 }), foregroundStyle('#5A2E25')]}>{props.detail}</Text>
        <ProgressView value={props.progress} modifiers={[tint('#241512')]} />
      </VStack>
    ),
    compactLeading: <Text>💪</Text>,
    compactTrailing: clock,
    minimal: <Text>💪</Text>,
    expandedLeading: <Text modifiers={[font({ size: 22 })]}>💪</Text>,
    expandedTrailing: clock,
    expandedCenter: (
      <Text modifiers={[bold()]}>{props.exercise}</Text>
    ),
    expandedBottom: (
      <VStack alignment="leading">
        <Text modifiers={[font({ size: 14 }), foregroundStyle('#FFFFFF')]}>{resting ? `Rest · then ${props.detail}` : props.detail}</Text>
        <ProgressView value={props.progress} modifiers={[tint('#F4907D')]} />
      </VStack>
    ),
  };
}

export default createLiveActivity<IslandProps>('WorkoutLiveActivity', WorkoutLiveActivity);
