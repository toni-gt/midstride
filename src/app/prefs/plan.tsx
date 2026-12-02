import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FieldLabel, PrefsScreen } from '@/components/PrefsScreen';
import { AppText, Button, Card, Chip } from '@/components/ui';
import { EQUIPMENT_LABEL } from '@/lib/library';
import { EQUIPMENT, MINUTES, usePrefs } from '@/lib/prefs';
import { syncReminders } from '@/lib/reminders';
import { colors } from '@/theme';

export default function PlanPrefs() {
  const { draft, set, save, dirty, planChanged, error } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const onSave = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { rebuilt } = await save();
      if (rebuilt) syncReminders().catch(() => {});
      setMsg(rebuilt ? 'Saved. Your plan has been rebuilt from today.' : 'Saved.');
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PrefsScreen
      title="My plan"
      icon="calendar-heart"
      tint="rose"
      intro="Changing these rebuilds your plan from today. Your history and records stay."
      loading={!draft && !error}
      footer={
        <>
          <Button label={planChanged ? 'Save and rebuild my plan' : 'Save changes'} onPress={onSave} loading={busy} disabled={!dirty} />
          {msg ? (
            <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
              {msg}
            </AppText>
          ) : null}
        </>
      }
    >
      {error ? <AppText color={colors.danger}>{error}</AppText> : null}
      {draft ? (
        <>
          <Card>
            <FieldLabel>Days a week</FieldLabel>
            <View style={styles.row}>
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <Chip key={d} compact label={String(d)} accessibilityLabel={`${d} day${d === 1 ? '' : 's'} a week`} selected={draft.days_per_week === d} onPress={() => set({ days_per_week: d })} />
              ))}
            </View>
            <FieldLabel>Minutes per session</FieldLabel>
            <View style={styles.row}>
              {MINUTES.map((m) => (
                <Chip key={m} compact label={`${m}`} accessibilityLabel={`${m} minutes`} selected={draft.minutes_pref === m} onPress={() => set({ minutes_pref: m })} />
              ))}
            </View>
          </Card>
          <Card>
            <FieldLabel hint="Leave them all off for a bodyweight plan.">Equipment you have</FieldLabel>
            <View style={styles.row}>
              {EQUIPMENT.map((q) => {
                const on = draft.equipment.includes(q);
                return (
                  <Chip
                    key={q}
                    label={EQUIPMENT_LABEL[q]}
                    selected={on}
                    onPress={() => set({ equipment: on ? draft.equipment.filter((x) => x !== q) : [...draft.equipment, q] })}
                  />
                );
              })}
            </View>
          </Card>
        </>
      ) : null}
    </PrefsScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
