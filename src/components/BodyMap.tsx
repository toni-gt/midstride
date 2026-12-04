import { Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Rect } from 'react-native-svg';
import { AppText, Segmented } from '@/components/ui';
import { colors } from '@/theme';
import { useState } from 'react';

// Muscle groups match exercises.muscle_groups in the database.
type Spot = { muscle: string; label: string; x: number; y: number; side: 'left' | 'right'; ly: number };

const FRONT: Spot[] = [
  { muscle: 'shoulders', label: 'Shoulders', x: 72, y: 78, side: 'left', ly: 70 },
  { muscle: 'chest', label: 'Chest', x: 112, y: 96, side: 'right', ly: 88 },
  { muscle: 'arms', label: 'Arms', x: 60, y: 128, side: 'left', ly: 128 },
  { muscle: 'core', label: 'Core', x: 100, y: 140, side: 'right', ly: 140 },
  { muscle: 'hips', label: 'Hips', x: 80, y: 176, side: 'left', ly: 184 },
  { muscle: 'legs', label: 'Legs', x: 112, y: 222, side: 'right', ly: 222 },
  { muscle: 'calves', label: 'Calves', x: 86, y: 286, side: 'left', ly: 290 },
];
const BACK: Spot[] = [
  { muscle: 'shoulders', label: 'Shoulders', x: 128, y: 78, side: 'right', ly: 70 },
  { muscle: 'back', label: 'Back', x: 92, y: 110, side: 'left', ly: 104 },
  { muscle: 'arms', label: 'Arms', x: 140, y: 128, side: 'right', ly: 136 },
  { muscle: 'glutes', label: 'Glutes', x: 88, y: 180, side: 'left', ly: 178 },
  { muscle: 'legs', label: 'Legs', x: 112, y: 230, side: 'right', ly: 226 },
  { muscle: 'calves', label: 'Calves', x: 86, y: 286, side: 'left', ly: 290 },
];

const W = 340;
const OFFSET = 70; // figure drawn in a 200-wide box, centred
const LABEL_LEFT = 8;
const LABEL_RIGHT = W - 8;

/** Tappable body diagram: front/back toggle, dots on each muscle group, labels at the sides. */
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
      <View style={{ width: W, height: 330 }}>
        <Svg width={W} height={330} viewBox={`0 0 ${W} 330`}>
          <G x={OFFSET} fill={colors.pinkSoft} stroke={colors.border} strokeWidth={2}>
            <Circle cx={100} cy={32} r={22} />
            <Rect x={84} y={52} width={32} height={14} rx={6} />
            <Rect x={62} y={64} width={76} height={110} rx={30} />
            <Rect x={36} y={70} width={24} height={104} rx={12} />
            <Rect x={140} y={70} width={24} height={104} rx={12} />
            <Ellipse cx={100} cy={180} rx={40} ry={22} />
            <Rect x={64} y={186} width={32} height={120} rx={16} />
            <Rect x={104} y={186} width={32} height={120} rx={16} />
          </G>
          {spots.map((s) => {
            const on = selected === s.muscle;
            const x = s.x + OFFSET;
            const lx = s.side === 'left' ? 64 : W - 64;
            return (
              <G key={s.muscle + view}>
                <Line x1={x} y1={s.y} x2={lx} y2={s.ly} stroke={on ? colors.salmonDeep : colors.border} strokeWidth={1.5} />
                <Circle cx={x} cy={s.y} r={on ? 10 : 8} fill={on ? colors.salmonDeep : colors.salmon} stroke={colors.white} strokeWidth={3} />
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
            style={{ position: 'absolute', left: s.x + OFFSET - 18, top: s.y - 18, width: 36, height: 36, borderRadius: 18 }}
          />
        ))}
      </View>
    </View>
  );
}
