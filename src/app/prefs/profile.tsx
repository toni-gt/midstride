import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FieldLabel, PrefsScreen } from '@/components/PrefsScreen';
import { AppText, Button, Card, Chip, TextField } from '@/components/ui';
import { FEELING_GOALS } from '@/lib/feelings';
import { LIFE_STAGES, SCHEDULES, usePrefs } from '@/lib/prefs';
import { syncReminders } from '@/lib/reminders';
import { colors } from '@/theme';

export default function ProfilePrefs() {
  const { draft, set, save, dirty, planChanged, error } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const onSave = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { rebuilt } = await save();
      // Feeling goals change the wording of reminders, so rebuild them on every save.
      syncReminders().catch(() => {});
      setMsg(rebuilt ? 'Saved. Your plan has been rebuilt from today.' : 'Saved.');
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PrefsScreen
      title="Personal information"
      icon="account-heart-outline"
      tint="blossom"
      intro="Only you can see this. The questions under About you are optional."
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
            <TextField label="Your first name" value={draft.display_name} onChangeText={(t) => set({ display_name: t })} autoComplete="given-name" maxLength={40} />
          </Card>
          <Card>
            <AppText variant="heading">How you want to feel</AppText>
            <FieldLabel hint="Pick up to two. Your reminders and messages are written around them.">Your why</FieldLabel>
            <View style={styles.row}>
              {FEELING_GOALS.map((g) => {
                const on = draft.feeling_goals.includes(g.value);
                return (
                  <Chip
                    key={g.value}
                    label={g.label}
                    selected={on}
                    onPress={() =>
                      set({
                        feeling_goals: on
                          ? draft.feeling_goals.filter((x) => x !== g.value)
                          : [...draft.feeling_goals, g.value].slice(-2),
                      })
                    }
                  />
                );
              })}
            </View>
          </Card>
          <Card>
            <AppText variant="heading">About you</AppText>
            <FieldLabel hint="Postpartum adds gentle pelvic floor work to every session. Get the all-clear from your doctor or midwife first.">Life stage</FieldLabel>
            <View style={styles.row}>
              {LIFE_STAGES.map((o) => (
                <Chip key={o.v} label={o.label} selected={draft.life_stage === o.v} onPress={() => set({ life_stage: o.v })} />
              ))}
            </View>
            <FieldLabel hint="For example Ozempic, Wegovy, Mounjaro or Zepbound. We only store yes or no.">Taking a GLP-1 medication?</FieldLabel>
            <View style={styles.row}>
              <Chip label="Yes" selected={draft.on_glp1} onPress={() => set({ on_glp1: true })} />
              <Chip label="No" selected={!draft.on_glp1} onPress={() => set({ on_glp1: false })} />
            </View>
            <FieldLabel>Work schedule</FieldLabel>
            <View style={styles.row}>
              {SCHEDULES.map((o) => (
                <Chip key={o.v} label={o.label} selected={draft.schedule_type === o.v} onPress={() => set({ schedule_type: o.v })} />
              ))}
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
