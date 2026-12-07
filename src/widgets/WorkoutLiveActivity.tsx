import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { bold, font, foregroundStyle, monospacedDigit, padding } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';
import type { IslandProps } from './types';

// iPhone: the Dynamic Island and Lock Screen card while a workout is in progress.
// Compiled to SwiftUI at build time: no hooks, no outside variables, only @expo/ui components.
function WorkoutLiveActivity(props: IslandProps) {
  'widget';
  const resting = props.resting && props.restEndsAt != null && props.restStartAt != null;
  const clock = resting ? (
    <Text
      timerInterval={{ lower: new Date(props.restStartAt as number), upper: new Date(props.restEndsAt as number) }}
      modifiers={[monospacedDigit(), bold(), foregroundStyle('#F4907D')]}
    />
  ) : (
    <Text date={new Date(props.startedAt)} dateStyle="timer" modifiers={[monospacedDigit(), foregroundStyle('#FFFFFF')]} />
  );
  return {
    banner: (
      <VStack alignment="leading" modifiers={[padding({ all: 14 })]}>
        <HStack>
          <Text modifiers={[bold(), foregroundStyle('#B9472F')]}>Allbody+</Text>
          <Spacer />
          <Text modifiers={[font({ size: 13 }), foregroundStyle('#6E4F4A')]}>{resting ? 'Rest' : props.title}</Text>
          {clock}
        </HStack>
        <Text modifiers={[font({ size: 20 }), bold()]}>{props.exercise}</Text>
        <Text modifiers={[font({ size: 14 }), foregroundStyle('#6E4F4A')]}>{props.detail}</Text>
        <ProgressView value={props.progress} />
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
        <ProgressView value={props.progress} />
      </VStack>
    ),
  };
}

export default createLiveActivity<IslandProps>('WorkoutLiveActivity', WorkoutLiveActivity);
