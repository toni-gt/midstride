import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, space, TAP, type } from '@/theme';

// ---------- Layout ----------

export function Screen({
  children,
  footer,
  scroll = true,
  background,
}: {
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  /** Drawn behind the whole screen, including under the status bar (e.g. a photo). */
  background?: ReactNode;
}) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={styles.scrollContent}>{children}</View>
  );
  const inner = (
    <SafeAreaView style={background ? { flex: 1 } : styles.screen} edges={['top', 'bottom']}>
      <View style={styles.frame}>
        {body}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
    </SafeAreaView>
  );
  if (!background) return inner;
  return (
    <View style={styles.screen}>
      {background}
      {inner}
    </View>
  );
}

// ---------- Text ----------

type Variant = keyof typeof type;

export function AppText({
  variant = 'body',
  color = colors.ink,
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: string }) {
  return <Text {...rest} style={[type[variant], { color }, style]} />;
}

/**
 * The app's name ("Allbody+" or "Allbody Plus") in small capitals, for use inside a line of text:
 * capitals at 80% of the surrounding size, so they sit at about the height of lowercase letters.
 * `size` is the surrounding text's font size. Screen readers still hear the normal words.
 */
export function Brand({ name = 'Allbody+', size }: { name?: string; size: number }) {
  return <Text style={{ fontSize: Math.round(size * 0.8), letterSpacing: size * 0.04 }}>{name.toUpperCase()}</Text>;
}

const BRAND_NAMES = /(Allbody\+|Allbody Plus)/;

/** Text with every "Allbody+" and "Allbody Plus" shown in small capitals (see Brand). */
export function withBrand(text: string, size: number = type.body.fontSize) {
  return text
    .split(BRAND_NAMES)
    .map((part, i) => (i % 2 ? <Brand key={i} name={part} size={size} /> : part))
    .filter((part) => part !== '');
}

// ---------- Buttons ----------

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  accessibilityHint,
  style,
  chevron,
  caps,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'quiet';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  style?: ViewStyle;
  /** A right-pointing chevron after the label, for "go on" calls to action. */
  chevron?: boolean;
  /** Shows the label in capitals (screen readers still read the normal words). */
  caps?: boolean;
}) {
  const fg = disabled ? colors.inkSoft : variant === 'primary' ? colors.white : colors.salmonDeep;
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: pressed ? colors.salmonPressed : colors.salmonDeep },
        variant === 'secondary' && {
          backgroundColor: pressed ? colors.pinkSoft : colors.surface,
          borderWidth: 2,
          borderColor: colors.salmonDeep,
        },
        variant === 'quiet' && { backgroundColor: pressed ? colors.pinkSoft : 'transparent' },
        disabled && !loading && variant === 'primary' && { backgroundColor: colors.border },
        disabled && !loading && variant !== 'primary' && { borderColor: colors.border, backgroundColor: 'transparent' },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.white : colors.salmonDeep} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs }}>
          <AppText
            variant="bodyStrong"
            color={fg}
            style={[{ textAlign: 'center' }, caps && { textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: '800' }]}
          >
            {withBrand(label, type.bodyStrong.fontSize)}
          </AppText>
          {chevron ? <Ionicons name="chevron-forward" size={20} color={fg} accessibilityElementsHidden importantForAccessibility="no" /> : null}
        </View>
      )}
    </Pressable>
  );
}

// ---------- Answer option (single or multi select) ----------

export function OptionCard({
  label,
  description,
  selected,
  onPress,
  multi,
}: {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  multi?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        selected && styles.optionSelected,
        pressed && !selected && { backgroundColor: colors.blush },
      ]}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{label}</AppText>
        {description ? (
          <AppText variant="small" color={colors.inkSoft} style={{ marginTop: 2 }}>
            {description}
          </AppText>
        ) : null}
      </View>
      <View
        style={[
          multi ? styles.checkbox : styles.radio,
          selected && { backgroundColor: colors.salmonDeep, borderColor: colors.salmonDeep },
        ]}
      >
        {selected ? <AppText style={styles.checkMark}>✓</AppText> : null}
      </View>
    </Pressable>
  );
}

// ---------- Text field ----------

export function TextField({ label, error, onFocus, onBlur, ...rest }: TextInputProps & { label: string; error?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: space.md }}>
      <AppText variant="bodyStrong" style={{ marginBottom: space.xs }}>
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.inkSoft}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          focused && { borderColor: colors.salmonDeep },
          error ? { borderColor: colors.danger } : null,
          { outlineStyle: 'none' } as object,
        ]}
      />
      {error ? (
        <AppText variant="small" color={colors.danger} style={{ marginTop: space.xs }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

// ---------- Progress ----------

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
    >
      <View style={[styles.fill, { width: `${pct * 100}%` }]} />
    </View>
  );
}

// ---------- Chips and toggles ----------

export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
  compact,
  big,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  compact?: boolean;
  big?: boolean; // tall, full-width chip for onboarding answers
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={onPress ? { selected: !!selected } : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.chip,
        compact && { width: 38, paddingHorizontal: 0 },
        big && { minHeight: 48, paddingHorizontal: 0, borderRadius: radius.lg, borderWidth: 2 },
        selected && { backgroundColor: colors.ink, borderColor: colors.ink },
        pressed && !selected && { backgroundColor: colors.pinkSoft },
      ]}
    >
      <AppText variant={big ? 'bodyStrong' : 'small'} color={selected ? colors.white : colors.ink} style={{ fontWeight: big ? '700' : '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, on && { backgroundColor: colors.surface, ...shadow }]}
          >
            <AppText variant="bodyStrong" color={on ? colors.ink : colors.inkSoft}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <AppText variant="heading">{value}</AppText>
      <AppText variant="small" color={colors.inkSoft}>
        {label}
      </AppText>
    </View>
  );
}

export const shadow = {
  shadowColor: '#000000',
  shadowOpacity: 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
} as const;

// ---------- Card ----------

export function Card({ children, tone = 'surface', style }: { children: ReactNode; tone?: 'surface' | 'pink'; style?: ViewStyle }) {
  return (
    <View style={[styles.card, tone === 'pink' && { backgroundColor: colors.pinkSoft, borderColor: colors.pinkSoft }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.blush },
  frame: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  scrollContent: { flexGrow: 1, padding: space.lg, paddingBottom: space.xl },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, gap: space.sm },
  button: {
    minHeight: TAP,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  option: {
    minHeight: TAP + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: 10,
    paddingHorizontal: space.md,
    marginBottom: space.sm,
  },
  optionSelected: { backgroundColor: colors.pinkSoft, borderColor: colors.salmonDeep },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: colors.white, fontSize: 14, lineHeight: 18, fontWeight: '700' },
  input: {
    minHeight: TAP,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.ink,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: { flexDirection: 'row', backgroundColor: colors.pinkSoft, borderRadius: radius.pill, padding: 4 },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.pinkSoft, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.salmon },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    marginBottom: space.md,
  },
});
