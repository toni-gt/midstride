import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { PrefsScreen } from '@/components/PrefsScreen';
import { SettingsGroup, SettingsSwitch } from '@/components/SettingsRow';
import { AppText, Brand, Button, Card } from '@/components/ui';
import { WheelPicker } from '@/components/WheelPicker';
import { ensureNotificationPermission, loadReminderPrefs, MOTIVATION_HOUR, motivationFor, ReminderPrefs, saveReminderPrefs, syncReminders, timeLabel } from '@/lib/reminders';
import { setNotifyFriends } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { colors, radius, space, type } from '@/theme';

// 5:00 AM to 11:00 PM in 15-minute steps, as minutes after midnight.
const TIMES = Array.from({ length: (23 - 5) * 4 + 1 }, (_, i) => 5 * 60 + i * 15);


export default function RemindersPrefs() {
  const [prefs, setPrefs] = useState<ReminderPrefs>(loadReminderPrefs);
  const [blocked, setBlocked] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [tomorrowLine] = useState(() => {
    const d = new Date();
    return motivationFor(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, MOTIVATION_HOUR, 0));
  });
  const native = Platform.OS === 'ios' || Platform.OS === 'android';
  const [friends, setFriends] = useState(true);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('notify_friends')
      .maybeSingle()
      .then(({ data }) => {
        if (data) setFriends(data.notify_friends !== false);
      });
  }, []);

  const toggleFriends = async (v: boolean) => {
    if (v && !(await ensureNotificationPermission())) {
      setBlocked(true);
      return;
    }
    setFriends(v);
    try {
      await setNotifyFriends(v);
      setMsg(v ? 'You’ll hear when friends cheer you on.' : 'Friend notifications are off.');
    } catch {
      setFriends(!v);
      setMsg('Could not save that. Please try again.');
    }
  };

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
          <AppText style={{ marginBottom: space.sm }}>Notifications are turned off for <Brand name="Allbody Plus" size={type.body.fontSize} />. Turn them on in your phone’s settings to get reminders.</AppText>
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
        />
        <SettingsSwitch
          icon="party-popper"
          tint="rose"
          label="Cheers from friends"
          sub="When someone in your circle cheers, nudges or joins"
          value={friends}
          onChange={toggleFriends}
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
          <WheelPicker
            label="Workout reminder time"
            values={TIMES}
            value={prefs.hour * 60 + prefs.minute}
            format={(t) => timeLabel(Math.floor(t / 60), t % 60)}
            onChange={(t) => apply({ ...prefs, hour: Math.floor(t / 60), minute: t % 60 })}
          />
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
  timeHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  timeBadge: { backgroundColor: colors.pinkSoft, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm },
});
