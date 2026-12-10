import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "@/components/ui";
import { POLICY } from "@/content/privacy";
import { colors, radius, space } from "@/theme";

// The version of the terms she agrees to: the "Last updated" date of the Terms of Use.
export const TERMS_VERSION = POLICY.updated;

/**
 * One tap to agree to the Terms of Use and Privacy Policy before her plan is saved.
 * The save button stays off until she taps it.
 */
export function AgreeBox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel="I agree to the Terms of Use and Privacy Policy"
      onPress={() => onChange(!checked)}
      style={[styles.box, checked && styles.boxOn]}
    >
      <View style={[styles.tick, checked && styles.tickOn]}>
        {checked ? (
          <Ionicons name="checkmark" size={18} color={colors.white} />
        ) : null}
      </View>
      <AppText style={{ flex: 1 }}>
        I agree to the{' '}
        <AppText color={colors.salmonDeep} style={styles.link} onPress={() => router.push('/terms')}>
          Terms of Use
        </AppText>{' '}
        and{' '}
        <AppText color={colors.salmonDeep} style={styles.link} onPress={() => router.push('/privacy')}>
          Privacy Policy
        </AppText>
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginTop: space.sm,
  },
  boxOn: { borderColor: colors.salmonDeep, backgroundColor: colors.pinkSoft },
  tick: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.inkSoft,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  tickOn: {
    backgroundColor: colors.salmonDeep,
    borderColor: colors.salmonDeep,
  },
  link: { textDecorationLine: "underline", fontWeight: "700" },
});
