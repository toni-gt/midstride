import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Line } from 'react-native-svg';
import { AppText, Segmented } from '@/components/ui';
import { bodyMapPhoto } from '@/content/demos';
import { colors, radius } from '@/theme';

// x/y are where the dot sits on the photo panel; ly is the label's height at the side.
type Spot = { muscle: string; label: string; x: number; y: number; side: 'left' | 'right'; ly: number };

// Placed on the model photos (front: standing facing the camera; back: standing from behind, dumbbells pressed overhead).
const FRONT: Spot[] = [
  { muscle: 'shoulders', label: 'Shoulders', x: 126, y: 72, side: 'left', ly: 58 },
  { muscle: 'chest', label: 'Chest', x: 177, y: 92, side: 'right', ly: 84 },
  { muscle: 'arms', label: 'Arms', x: 103, y: 101, side: 'left', ly: 110 },
  { muscle: 'core', label: 'Core', x: 177, y: 121, side: 'right', ly: 134 },
  { muscle: 'hips', label: 'Hips', x: 146, y: 156, side: 'left', ly: 162 },
  { muscle: 'legs', label: 'Legs', x: 195, y: 189, side: 'right', ly: 192 },
  { muscle: 'calves', label: 'Calves', x: 166, y: 276, side: 'left', ly: 270 },
];
const BACK: Spot[] = [
  { muscle: 'arms', label: 'Arms', x: 129, y: 55, side: 'left', ly: 44 },
  { muscle: 'shoulders', label: 'Shoulders', x: 206, y: 69, side: 'right', ly: 64 },
  { muscle: 'back', label: 'Back', x: 154, y: 95, side: 'left', ly: 100 },
  { muscle: 'glutes', label: 'Glutes', x: 188, y: 168, side: 'right', ly: 166 },
  { muscle: 'legs', label: 'Legs', x: 151, y: 219, side: 'left', ly: 212 },
  { muscle: 'calves', label: 'Calves', x: 151, y: 267, side: 'left', ly: 264 },
];

const W = 340;
const H = 330;
// The photo panel: a portrait window in the middle, with the labels either side.
const PHOTO_LEFT = 70;
const PHOTO_W = 200;
const LABEL_LEFT = 8;
const LABEL_RIGHT = W - 8;

/** Tappable body map on a real photo of the model: front/back toggle, dots on each muscle group, labels at the sides. */
export function BodyMap({ selected, onSelect }: { selected: string | null; onSelect: (m: string | null) => void }) {
  const [view, setView] = useState<'front' | 'back'>('front');
  const spots = view === 'front' ? FRONT : BACK;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 220, marginBottom: 12 }}>
        <Segmented
          options={[
            { value: 'front', label: 'Front' },
            { value: 'back', label: 'Back' },
          ]}
          value={view}
          onChange={setView}
        />
      </View>
      <View style={{ width: W, height: H }}>
        {/* The square photo is shown 330 px tall and cropped to the portrait panel, centred on her. */}
        <View
          style={{ position: 'absolute', left: PHOTO_LEFT, top: 0, width: PHOTO_W, height: H, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surface }}
          accessibilityRole="image"
          accessibilityLabel={view === 'front' ? 'Model seen from the front' : 'Model seen from behind'}
        >
          <Image
            source={{ uri: bodyMapPhoto(view) }}
            style={{ position: 'absolute', left: -(H - PHOTO_W) / 2, top: 0, width: H, height: H }}
            contentFit="cover"
            transition={150}
          />
          <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(28,18,16,0.18)' }} />
        </View>
        <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }} pointerEvents="none">
          {spots.map((s) => {
            const on = selected === s.muscle;
            const lx = s.side === 'left' ? 64 : W - 64;
            return (
              <G key={s.muscle + view}>
                <Line x1={s.x} y1={s.y} x2={lx} y2={s.ly} stroke={on ? colors.salmonDeep : colors.light} strokeOpacity={on ? 1 : 0.7} strokeWidth={1.5} />
                <Circle cx={s.x} cy={s.y} r={on ? 10 : 8} fill={on ? colors.salmonDeep : colors.salmon} stroke={colors.light} strokeWidth={3} />
              </G>
            );
          })}
        </Svg>
        {spots.map((s) => {
          const on = selected === s.muscle;
          return (
            <Pressable
              key={'l' + s.muscle + view}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${s.label} exercises`}
              onPress={() => onSelect(on ? null : s.muscle)}
              hitSlop={8}
              style={{
                position: 'absolute',
                top: s.ly - 18,
                ...(s.side === 'left' ? { left: LABEL_LEFT - 4 } : { right: W - LABEL_RIGHT - 4 }),
                minWidth: 64,
                minHeight: 36,
                paddingHorizontal: 8,
                borderRadius: 18,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: on ? colors.salmonDeep : colors.surface,
                borderWidth: 1,
                borderColor: on ? colors.salmonDeep : colors.border,
              }}
            >
              <AppText variant="small" color={on ? colors.white : colors.ink} style={{ fontWeight: '600', fontSize: 13 }}>
                {s.label}
              </AppText>
            </Pressable>
          );
        })}
        {/* Tapping the dot itself works too */}
        {spots.map((s) => (
          <Pressable
            key={'d' + s.muscle + view}
            accessibilityElementsHidden
            importantForAccessibility="no"
            onPress={() => onSelect(selected === s.muscle ? null : s.muscle)}
            style={{ position: 'absolute', left: s.x - 18, top: s.y - 18, width: 36, height: 36, borderRadius: 18 }}
          />
        ))}
      </View>
    </View>
  );
}
