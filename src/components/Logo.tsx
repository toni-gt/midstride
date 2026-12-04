import Svg, { G, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';
import { A_PATH, WORDMARK_ADVANCE, WORDMARK_PATH } from './logoPaths';

// Brand mark: a rounded "a" with a "+" (logo option B). Shapes are glyph outlines, so no font is needed.

function Plus({ cx, cy, half, thick, color }: { cx: number; cy: number; half: number; thick: number; color: string }) {
  return (
    <>
      <Rect x={cx - half} y={cy - thick / 2} width={half * 2} height={thick} rx={thick / 2} fill={color} />
      <Rect x={cx - thick / 2} y={cy - half} width={thick} height={half * 2} rx={thick / 2} fill={color} />
    </>
  );
}

/** "allbody+" wordmark. Height sets the size; width follows. */
export function Wordmark({ height = 32, color = colors.ink }: { height?: number; color?: string }) {
  const textW = WORDMARK_ADVANCE * 0.1; // 389.6 in a 112-high box
  const half = 26;
  const vbW = textW + 16 + half * 2 + 4;
  return (
    <Svg
      width={(vbW / 112) * height}
      height={height}
      viewBox={`0 0 ${vbW} 112`}
      accessibilityRole="image"
      accessibilityLabel="Allbody Plus"
    >
      <Path d={WORDMARK_PATH} fill={color} transform="translate(0 86) scale(0.1)" />
      <Plus cx={textW + 16 + half} cy={half + 2} half={half} thick={17} color={colors.salmon} />
    </Svg>
  );
}

/** Square "a+" mark on its soft pink tile, as on the app icon. */
export function LogoMark({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" accessibilityElementsHidden importantForAccessibility="no">
      <Rect width={1024} height={1024} rx={230} fill={colors.pinkSoft} />
      <G transform="translate(512 512) scale(1.1) translate(-512 -512)">
        <Path d={A_PATH} fill={colors.salmonDeep} transform="translate(116 786) scale(0.84)" />
        <Plus cx={774.5} cy={341} half={110} thick={72} color={colors.salmon} />
      </G>
    </Svg>
  );
}
