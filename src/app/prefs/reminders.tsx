import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { FieldLabel, PrefsScreen } from '@/components/PrefsScreen';
import { SettingsGroup, SettingsSwitch } from '@/components/SettingsRow';
import { AppText, Button, Card, Chip } from '@/components/ui';
import { ensureNotificationPermission, loadReminderPrefs, MOTIVATION_HOUR, motivationFor, ReminderPrefs, saveReminderPrefs, syncReminders, timeLabel } from '@/lib/reminders';
import { colors, radius, space } from '@/theme';

const HOURS = Array.from({ length: 19 }, (_, i) => i + 5); // 5 AM to 11 PM
const MINUTES = [0, 15, 30, 45];

const hourLabel = (h: number) => timeLabel(h, 0).replace(/[:.]00/, '');

export default function RemindersPrefs() {
  const [prefs, setPrefs] = useState<ReminderPrefs>(loadReminderPrefs);
  const [blocked, setBlocked] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const hourScroll = useRef<ScrollViewInstance>(null);
  const [tomorrowLine] = useState(() => {
    const d = new Date();
    return motivationFor(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, MOTIVATION_HOUR, 0));
  });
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
      setMsg(next.workouts || next.motivation ? `Saved. ${n} notification${n === 1 ? '' : 's'} set for the next 4 weeks.` : 'Reminders are off.');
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
    <PrefsScreen title="Reminders" icon="bell-ring-outline" tint="gold" intro="A nudge on your workout days, and a kind message every morning.">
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
          sub={`Workout days at ${timeLabel(prefs.hour, prefs.minute)}`}
          value={prefs.workouts}
          onChange={(v) => apply({ ...prefs, workouts: v })}
          disabled={!native}
        />
        <SettingsSwitch
          icon="hand-heart-outline"
          tint="blossom"
          label="Motivational messages"
          sub={`Every morning at ${timeLabel(MOTIVATION_HOUR, 0)}`}
          value={prefs.motivation}
          onChange={(v) => apply({ ...prefs, motivation: v })}
          disabled={!native}
          last
        />
      </SettingsGroup>

      {prefs.workouts ? (
        <Card>
          <View style={styles.timeHead}>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">Workout reminder time</AppText>
              <AppText variant="small" color={colors.inkSoft}>
                Your local time
              </AppText>
            </View>
            <View style={styles.timeBadge}>
              <AppText variant="heading" color={colors.salmonDeep}>
                {timeLabel(prefs.hour, prefs.minute)}
              </AppText>
            </View>
          </View>
          <FieldLabel>Hour</FieldLabel>
          <ScrollView ref={hourScroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hourRow} style={{ marginHorizontal: -space.lg }}>
            <View style={{ width: space.lg - 6 }} />
            {HOURS.map((h) => (
              <View
                key={h}
                // Open with her chosen hour in view.
                onLayout={h === prefs.hour ? (e) => hourScroll.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 80), animated: false }) : undefined}
              >
                <Chip label={hourLabel(h)} accessibilityLabel={timeLabel(h, prefs.minute)} selected={prefs.hour === h} onPress={() => apply({ ...prefs, hour: h })} />
              </View>
            ))}
            <View style={{ width: space.lg - 6 }} />
          </ScrollView>
          <FieldLabel>Minutes</FieldLabel>
          <View style={styles.row}>
            {MINUTES.map((m) => (
              <Pressable
                key={m}
                accessibilityRole="radio"
                accessibilityState={{ selected: prefs.minute === m }}
                accessibilityLabel={timeLabel(prefs.hour, m)}
                onPress={() => apply({ ...prefs, minute: m })}
                style={[styles.minute, prefs.minute === m && styles.minuteOn]}
              >
                <AppText variant="bodyStrong" color={prefs.minute === m ? colors.white : colors.ink}>
                  :{String(m).padStart(2, '0')}
                </AppText>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      {prefs.motivation ? (
        <Card tone="pink">
          <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: 4 }}>
            Tomorrow at {timeLabel(MOTIVATION_HOUR, 0)}
          </AppText>
          <AppText variant="bodyStrong">“{tomorrowLine}”</AppText>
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
  hourRow: { flexDirection: 'row', gap: 6 },
  timeHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  timeBadge: { backgroundColor: colors.pinkSoft, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm },
  minute: { flex: 1, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  minuteOn: { backgroundColor: colors.ink, borderColor: colors.ink },
});
