import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MoodPicker } from "@/components/MoodPicker";
import { AppText, Button, Chip } from "@/components/ui";
import { MOODS_BEFORE, type Mood } from "@/lib/feelings";
import { useAuth } from "@/lib/auth";
import { loadPlannedItems, saveCheckin } from "@/workout/api";
import { useStartWorkout } from "@/workout/useStart";
import { colors, radius, space } from "@/theme";

const SCALE = [
  { v: 1, label: "Very low" },
  { v: 2, label: "Low" },
  { v: 3, label: "OK" },
  { v: 4, label: "Good" },
  { v: 5, label: "Great" },
];

const SYMPTOMS = [
  { v: "joint_pain", label: "Sore joints" },
  { v: "hot_flash", label: "Hot flashes" },
  { v: "nausea", label: "Nausea" },
  { v: "brain_fog", label: "Brain fog" },
];

// Quick check-in before today's planned session. Low energy, poor sleep, sore joints or nausea
// make the session lighter or swap in gentler versions (adapt_today).
export default function CheckIn() {
  const { pw, title } = useLocalSearchParams<{ pw: string; title?: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const { start, starting, error: startError } = useStartWorkout();
  const [mood, setMood] = useState<Mood | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [sleep, setSleep] = useState<number | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async (skip: boolean) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      if (!skip && energy && sleep)
        await saveCheckin(session.user.id, energy, sleep, symptoms);
      const items = await loadPlannedItems(pw);
      await start({
        source: "plan",
        title: title ?? "Workout",
        items,
        plannedWorkoutId: pw,
        moodBefore: skip ? null : mood,
      });
    } catch (e) {
      setError((e as { message?: string })?.message ?? "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.blush }}
      edges={["top", "bottom"]}
    >
      <ScrollView
        contentContainerStyle={{
          padding: space.lg,
          maxWidth: 560,
          width: "100%",
          alignSelf: "center",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={styles.back}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <AppText
          variant="small"
          color={colors.salmonDeep}
          style={{ fontWeight: "700", letterSpacing: 0.6 }}
        >
          QUICK CHECK-IN
        </AppText>
        <AppText
          variant="title"
          accessibilityRole="header"
          style={{ marginBottom: space.xs }}
        >
          How are you today?
        </AppText>
        <AppText color={colors.inkSoft} style={{ marginBottom: space.lg }}>
          If it’s a rough day, we’ll make today’s session lighter or gentler.
          Showing up still counts, and we’ll ask again at the end.
        </AppText>

        <MoodPicker
          label="How are you feeling right now?"
          options={MOODS_BEFORE}
          value={mood}
          onChange={(m) => {
            setMood(m);
            // Drained usually means low energy: start her there (she can change it).
            if (m === "drained" && energy === null) setEnergy(2);
          }}
        />
        <Scale label="Energy" value={energy} onChange={setEnergy} />
        <Scale label="Last night’s sleep" value={sleep} onChange={setSleep} />

        <AppText variant="heading" style={{ marginBottom: space.sm }}>
          Anything bothering you?{" "}
          <AppText color={colors.inkSoft}>(optional)</AppText>
        </AppText>
        <View style={styles.chips}>
          {SYMPTOMS.map((s) => {
            const on = symptoms.includes(s.v);
            return (
              <Chip
                key={s.v}
                label={s.label}
                selected={on}
                onPress={() =>
                  setSymptoms((x) =>
                    on ? x.filter((y) => y !== s.v) : [...x, s.v],
                  )
                }
              />
            );
          })}
        </View>
        {error || startError ? (
          <AppText color={colors.danger}>{error ?? startError}</AppText>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label="Start workout"
          onPress={() => go(false)}
          loading={busy || starting}
          disabled={!mood && (!energy || !sleep)}
        />
        <Button
          label="Skip check-in"
          variant="quiet"
          onPress={() => go(true)}
          disabled={busy || starting}
        />
      </View>
    </SafeAreaView>
  );
}

function Scale({
  value,
  onChange,
  label,
}: {
  value: number | null;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <AppText variant="heading" style={{ marginBottom: space.sm }}>
        {label}
      </AppText>
      <View
        style={styles.scale}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {SCALE.map((s) => {
          const on = value === s.v;
          return (
            <Pressable
              key={s.v}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={s.label}
              onPress={() => onChange(s.v)}
              style={[
                styles.scaleItem,
                on && {
                  backgroundColor: colors.salmonDeep,
                  borderColor: colors.salmonDeep,
                },
              ]}
            >
              <AppText
                variant="bodyStrong"
                color={on ? colors.white : colors.ink}
              >
                {s.v}
              </AppText>
              <AppText
                style={{ fontSize: 12, lineHeight: 16 }}
                color={on ? colors.white : colors.inkSoft}
              >
                {s.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.md,
  },
  scale: { flexDirection: "row", gap: 6 },
  scaleItem: {
    flex: 1,
    minHeight: 64,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: space.xs,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    marginBottom: space.lg,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    gap: space.xs,
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
  },
});
