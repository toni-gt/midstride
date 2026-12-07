import { Column, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { paddingAll, weight } from '@expo/ui/jetpack-compose/modifiers';
import { createCustomNotification } from 'expo-widgets';
import type { IslandProps } from './types';

// Android: a pinned card in the notification shade (and status bar) while a workout is in progress.
// Compiled at build time: no hooks, no outside variables, only @expo/ui components.
function WorkoutNotification(props: IslandProps) {
  'widget';
  const resting = props.resting;
  const until = props.restUntil;
  return {
    collapsed: (
      <Column modifiers={[paddingAll(8)]}>
        <Row>
          <Text style={{ fontWeight: 'bold' }} maxLines={1} modifiers={[weight(1)]}>
            {`💪 ${props.exercise}`}
          </Text>
          <Text color="#B9472F" style={{ fontWeight: 'bold' }}>
            {resting ? `Rest until ${until}` : props.title}
          </Text>
        </Row>
        <Text color="#6E4F4A" maxLines={1}>
          {props.detail}
        </Text>
      </Column>
    ),
    expanded: (
      <Column modifiers={[paddingAll(12)]}>
        <Text color="#B9472F" style={{ fontWeight: 'bold' }}>
          {resting ? `Resting · back at ${until}` : `${props.title} · in progress`}
        </Text>
        <Text style={{ fontWeight: 'bold', fontSize: 20 }} maxLines={2}>
          {props.exercise}
        </Text>
        <Text color="#6E4F4A">{props.detail}</Text>
        <Spacer />
        <LinearProgressIndicator progress={props.progress} color="#B9472F" />
      </Column>
    ),
  };
}

export default createCustomNotification<IslandProps>('WorkoutNotification', WorkoutNotification);
