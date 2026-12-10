import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FieldLabel, PrefsScreen } from '@/components/PrefsScreen';
import { AppText, Button, Card, Chip } from '@/components/ui';
import { WheelPicker } from '@/components/WheelPicker';
import { EQUIPMENT_LABEL } from '@/lib/library';
import { EQUIPMENT, MINUTES, usePrefs } from '@/lib/prefs';
import { minutesLabel } from '@/lib/time';
import { syncReminders } from '@/lib/reminders';
import { colors } from '@/theme';

const DAYS = [1, 2, 3, 4, 5, 6, 7];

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
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <FieldLabel>Days a week</FieldLabel>
                <WheelPicker label="Days a week" values={DAYS} value={draft.days_per_week} unit="days" onChange={(d) => set({ days_per_week: d })} />
              </View>
              <View style={{ flex: 1 }}>
                <FieldLabel>Minutes each time</FieldLabel>
                <WheelPicker label="Minutes each time" values={MINUTES} value={draft.minutes_pref} format={minutesLabel} onChange={(m) => set({ minutes_pref: m })} />
              </View>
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
          <Card>
            <FieldLabel hint="5 to 10 minutes of easy cardio at the end: treadmill, bike or brisk walking. Adds a little time to each session.">
              Cardio finisher
            </FieldLabel>
            <View style={styles.row}>
              <Chip label="Add it" selected={draft.cardio_finisher} onPress={() => set({ cardio_finisher: true })} />
              <Chip label="No thanks" selected={!draft.cardio_finisher} onPress={() => set({ cardio_finisher: false })} />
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
