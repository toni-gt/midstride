import { HStack, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  background,
  bold,
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  offset,
  padding,
  progressViewStyle,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';
import type { IslandProps } from './types';

// iPhone: the Dynamic Island and Lock Screen card while a workout is in progress.
// Compiled to SwiftUI at build time: no hooks, no outside variables, only @expo/ui components.
// Lock Screen card: salmon pink, the a+ logo tile on the left, and a round timer on the right
// that empties as the rest runs out (between rests it fills with the workout's progress).
// Dynamic Island: dark, as the system draws it, with the a+ logo.
function WorkoutLiveActivity(props: IslandProps) {
  'widget';
  const resting = props.resting && props.restEndsAt != null && props.restStartAt != null;

  // The a+ logo: rust "a" with a salmon "+" on a light pink tile
  const logo = (
    <HStack spacing={0} modifiers={[frame({ width: 44, height: 44 }), background('#FDE2DC', shapes.roundedRectangle({ cornerRadius: 12 }))]}>
      <Text modifiers={[font({ size: 26, weight: 'heavy' }), foregroundStyle('#B04E36')]}>a</Text>
      <Text modifiers={[font({ size: 16, weight: 'heavy' }), foregroundStyle('#F08A70'), offset({ y: -8 })]}>+</Text>
    </HStack>
  );
  const smallLogo = (
    <HStack spacing={0}>
      <Text modifiers={[font({ size: 16, weight: 'heavy' }), foregroundStyle('#FDE2DC')]}>a</Text>
      <Text modifiers={[font({ size: 10, weight: 'heavy' }), foregroundStyle('#F4907D'), offset({ y: -5 })]}>+</Text>
    </HStack>
  );

  // Dynamic Island clock (on black)
  const clock = resting ? (
    <Text
      timerInterval={{ lower: new Date(props.restStartAt as number), upper: new Date(props.restEndsAt as number) }}
      modifiers={[monospacedDigit(), bold(), foregroundStyle('#F4907D')]}
    />
  ) : (
    <Text date={new Date(props.startedAt)} dateStyle="timer" modifiers={[monospacedDigit(), foregroundStyle('#FFFFFF')]} />
  );

  // Lock Screen round timer: the ring runs down on its own during rest
  const ring = resting ? (
    <ZStack modifiers={[frame({ width: 64, height: 64 })]}>
      <ProgressView
        timerInterval={{ lower: new Date(props.restStartAt as number), upper: new Date(props.restEndsAt as number) }}
        countsDown
        modifiers={[progressViewStyle('circular'), tint('#241512'), frame({ width: 64, height: 64 })]}
      />
      <VStack spacing={0}>
        <Text
          timerInterval={{ lower: new Date(props.restStartAt as number), upper: new Date(props.restEndsAt as number) }}
          modifiers={[monospacedDigit(), font({ size: 15, weight: 'bold' }), foregroundStyle('#241512'), frame({ width: 50 })]}
        />
        <Text modifiers={[font({ size: 9, weight: 'semibold' }), foregroundStyle('#5A2E25')]}>REST</Text>
      </VStack>
    </ZStack>
  ) : (
    <ZStack modifiers={[frame({ width: 64, height: 64 })]}>
      <ProgressView value={props.progress} modifiers={[progressViewStyle('circular'), tint('#241512'), frame({ width: 64, height: 64 })]} />
      <Text
        date={new Date(props.startedAt)}
        dateStyle="timer"
        modifiers={[monospacedDigit(), font({ size: 13, weight: 'bold' }), foregroundStyle('#241512'), frame({ width: 50 })]}
      />
    </ZStack>
  );

  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ all: 14 }), activityBackgroundTint('#F0A593')]}>
        {logo}
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 13 }), foregroundStyle('#5A2E25')]}>{resting ? `Rest · ${props.title}` : props.title}</Text>
          <Text modifiers={[font({ size: 19 }), bold(), foregroundStyle('#241512')]}>{props.exercise}</Text>
          <Text modifiers={[font({ size: 13 }), foregroundStyle('#5A2E25')]}>{props.detail}</Text>
        </VStack>
        <Spacer />
        {ring}
      </HStack>
    ),
    compactLeading: smallLogo,
    compactTrailing: clock,
    minimal: smallLogo,
    expandedLeading: smallLogo,
    expandedTrailing: clock,
    expandedCenter: <Text modifiers={[bold()]}>{props.exercise}</Text>,
    expandedBottom: (
      <VStack alignment="leading">
        <Text modifiers={[font({ size: 14 }), foregroundStyle('#FFFFFF')]}>{resting ? `Rest · then ${props.detail}` : props.detail}</Text>
        <ProgressView value={props.progress} modifiers={[tint('#F4907D')]} />
      </VStack>
    ),
  };
}

export default createLiveActivity<IslandProps>('WorkoutLiveActivity', WorkoutLiveActivity);
