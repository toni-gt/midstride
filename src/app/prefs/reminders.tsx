import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { FieldLabel, PrefsScreen } from '@/components/PrefsScreen';
import { SettingsGroup, SettingsSwitch } from '@/components/SettingsRow';
import { AppText, Button, Card, Chip } from '@/components/ui';
import { ensureNotificationPermission, loadReminderPrefs, MOTIVATION_LINES, ReminderPrefs, saveReminderPrefs, syncReminders, timeLabel } from '@/lib/reminders';
import { colors, space } from '@/theme';

const TIMES = [
  { h: 6, m: 0 },
  { h: 7, m: 0 },
  { h: 8, m: 0 },
  { h: 9, m: 0 },
  { h: 12, m: 0 },
  { h: 17, m: 0 },
  { h: 18, m: 0 },
  { h: 19, m: 0 },
  { h: 20, m: 0 },
];

export default function RemindersPrefs() {
  const [prefs, setPrefs] = useState<ReminderPrefs>(loadReminderPrefs);
  const [blocked, setBlocked] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const native = Platform.OS === 'ios' || Platform.OS === 'android';

  const apply = async (next: ReminderPrefs) => {
    setMsg(null);
    if ((next.workouts || next.motivation) && !(await ensureNotificationPermission())) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    setPrefs(next);
    saveReminderPrefs(next);
    try {
      const n = await syncReminders(next);
      setMsg(next.workouts || next.motivation ? `Saved. ${n} reminder${n === 1 ? '' : 's'} set for the next 3 weeks.` : 'Reminders are off.');
    } catch {
      setMsg('Saved. Reminders will update next time you open the app.');
    }
  };

  useEffect(() => {
    // Rebuild on open so the list matches her current plan.
    syncReminders(prefs).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <PrefsScreen title="Reminders" icon="bell-ring-outline" tint="gold" intro="Gentle nudges on your workout days, and a little encouragement in between.">
      {!native ? (
        <Card tone="pink">
          <AppText>Reminders work in the phone app.</AppText>
        </Card>
      ) : null}
      {blocked ? (
        <Card tone="pink">
          <AppText style={{ marginBottom: space.sm }}>Notifications are turned off for Allbody Plus. Turn them on in your phone’s settings to get reminders.</AppText>
          <Button label="Open settings" variant="secondary" onPress={() => Linking.openSettings()} />
        </Card>
      ) : null}

      <SettingsGroup>
        <SettingsSwitch
          icon="calendar-heart"
          tint="rose"
          label="Workout reminders"
          sub="On the days your plan has a session"
          value={prefs.workouts}
          onChange={(v) => apply({ ...prefs, workouts: v })}
          disabled={!native}
        />
        <SettingsSwitch
          icon="hand-heart-outline"
          tint="blossom"
          label="Motivational messages"
          sub="Two kind notes a week, on rest days"
          value={prefs.motivation}
          onChange={(v) => apply({ ...prefs, motivation: v })}
          disabled={!native}
          last
        />
      </SettingsGroup>

      {prefs.workouts || prefs.motivation ? (
        <Card>
          <FieldLabel hint="Your local time">Remind me at</FieldLabel>
          <View style={styles.row}>
            {TIMES.map((t) => (
              <Chip
                key={t.h}
                label={timeLabel(t.h, t.m)}
                selected={prefs.hour === t.h && prefs.minute === t.m}
                onPress={() => apply({ ...prefs, hour: t.h, minute: t.m })}
              />
            ))}
          </View>
        </Card>
      ) : null}

      {prefs.motivation ? (
        <Card tone="pink">
          <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: 4 }}>
            A message you might get
          </AppText>
          <AppText variant="bodyStrong">“{MOTIVATION_LINES[new Date().getDate() % MOTIVATION_LINES.length]}”</AppText>
        </Card>
      ) : null}

      {msg ? (
        <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.sm }}>
          {msg}
        </AppText>
      ) : null}
    </PrefsScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
