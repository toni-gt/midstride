import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Wordmark } from '@/components/Logo';
import { IconBubble, SettingsGroup, SettingsRow } from '@/components/SettingsRow';
import { TabScreen } from '@/components/TabScreen';
import { AppText, shadow } from '@/components/ui';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { EQUIPMENT_LABEL } from '@/lib/library';
import { health } from '@/lib/health';
import { healthConnected } from '@/lib/healthSync';
import { usePrefs } from '@/lib/prefs';
import { openMembership } from '@/lib/membership';
import { loadReminderPrefs, MOTIVATION_HOUR, timeLabel } from '@/lib/reminders';
import { minutesLabel } from '@/lib/time';
import { PENDING_EMAIL_KEY, storeGet } from '@/onboarding/store';
import { colors, radius, space } from '@/theme';

export default function SettingsTab() {
  const router = useRouter();
  const { session } = useAuth();
  const access = useAccess();
  const guest = !!session?.user.is_anonymous;
  const pendingEmail = storeGet(PENDING_EMAIL_KEY);
  const { saved, error } = usePrefs();
  const reminders = loadReminderPrefs();
  const healthName = health.name ?? (Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect');

  const name = saved?.display_name.trim() || 'Your profile';
  const initial = (saved?.display_name.trim()[0] ?? '').toUpperCase();
  const equipment = saved?.equipment.length
    ? saved.equipment.map((e) => EQUIPMENT_LABEL[e] ?? e).join(', ')
    : 'Bodyweight only';

  const share = () =>
    Share.share({
      message: 'I’m training with Allbody Plus, strength training made for plus-size women. Come try it with me!',
    }).catch(() => {});

  return (
    <TabScreen title="Settings">
      {!saved ? (
        error ? (
          <AppText color={colors.danger}>{error}</AppText>
        ) : (
          <ActivityIndicator color={colors.salmonDeep} size="large" />
        )
      ) : (
        <>
          {/* Profile card */}
          <View style={styles.profileCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name}. Personal information`}
              onPress={() => router.push('/prefs/profile')}
              style={({ pressed }) => [styles.profileTop, pressed && { opacity: 0.8 }]}
            >
              <LinearGradient colors={['#5A3A33', '#8A5444']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
                {initial ? (
                  <AppText style={styles.avatarText}>{initial}</AppText>
                ) : (
                  <Ionicons name="person" size={30} color={colors.salmonDeep} />
                )}
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <AppText variant="title" numberOfLines={1}>
                  {name}
                </AppText>
                <AppText variant="small" color={colors.inkSoft}>
                  Personal information
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.inkSoft} />
            </Pressable>
            <View style={styles.profileDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={guest ? 'My account. Save my plan to an email' : 'My account. Manage'}
              onPress={() => router.push('/prefs/account')}
              style={({ pressed }) => [styles.accountRow, pressed && { opacity: 0.8 }]}
            >
              <IconBubble icon="card-account-details-star-outline" tint="blossom" size={32} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">My account</AppText>
                {guest ? (
                  <AppText variant="small" color={colors.salmonDeep}>
                    {pendingEmail ? 'Confirm your email to finish saving' : 'Saved on this phone only'}
                  </AppText>
                ) : (
                  <AppText variant="small" color={colors.inkSoft} numberOfLines={1}>
                    {session?.user.email}
                  </AppText>
                )}
              </View>
              <View style={styles.pill}>
                <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700' }}>
                  {guest ? 'Save' : 'Manage'}
                </AppText>
              </View>
            </Pressable>
          </View>

          <SettingsGroup title="My progress">
            <SettingsRow
              icon="chart-line"
              tint="rose"
              label="Progress"
              sub="Your streak, workouts, strength and body"
              onPress={() => router.push('/progress')}
              last
            />
          </SettingsGroup>

          <SettingsGroup title="My training">
            <SettingsRow
              icon="calendar-heart"
              tint="rose"
              label="My plan"
              value={`${saved.days_per_week} days · ${minutesLabel(saved.minutes_pref)}`}
              onPress={() => router.push('/prefs/plan')}
            />
            <SettingsRow icon="dumbbell" tint="lilac" label="Equipment" value={equipment} onPress={() => router.push('/prefs/plan')} />
            <SettingsRow
              icon="tape-measure"
              tint="peach"
              label="Units of measurement"
              value={saved.units === 'imperial' ? 'Pounds' : 'Kilograms'}
              onPress={() => router.push('/prefs/units')}
            />
            <SettingsRow
              icon="flower-tulip-outline"
              tint="mint"
              label="About you"
              sub="Optional answers that tailor your tips"
              onPress={() => router.push('/prefs/profile')}
              last
            />
          </SettingsGroup>

          <SettingsGroup title="Reminders & health">
            <SettingsRow
              icon="bell-ring-outline"
              tint="gold"
              label="Workout reminders"
              value={reminders.workouts ? timeLabel(reminders.hour, reminders.minute) : 'Off'}
              onPress={() => router.push('/prefs/reminders')}
            />
            <SettingsRow
              icon="hand-heart-outline"
              tint="blossom"
              label="Motivational messages"
              value={reminders.motivation ? `Daily, ${timeLabel(MOTIVATION_HOUR, 0)}` : 'Off'}
              onPress={() => router.push('/prefs/reminders')}
            />
            <SettingsRow
              icon="heart-pulse"
              tint="rose"
              label={healthName}
              sub="Save workouts and calories burned"
              value={healthConnected() ? 'Connected' : undefined}
              action={healthConnected() ? undefined : 'Connect'}
              onPress={() => router.push('/prefs/health')}
              last
            />
          </SettingsGroup>

          <SettingsGroup title="Membership">
            <SettingsRow
              icon="crown-outline"
              tint="gold"
              label="Allbody Membership"
              sub="Manage or cancel your subscription"
              onPress={() => session && openMembership(session.user.id, () => access.refresh())}
              last
            />
          </SettingsGroup>

          <SettingsGroup title="More">
            <SettingsRow icon="email-heart-outline" tint="rose" label="Send feedback" sub="Ideas, problems or things you love" onPress={() => router.push('/prefs/feedback')} />
            <SettingsRow icon="gift-outline" tint="blossom" label="Share with friends" onPress={share} />
            <SettingsRow icon="shield-lock-outline" tint="sky" label="Privacy Policy" onPress={() => router.push('/privacy')} />
            <SettingsRow icon="file-document-outline" tint="lilac" label="Terms of Use" onPress={() => router.push('/terms')} last />
          </SettingsGroup>

          <View style={styles.footer}>
            <Wordmark height={22} color={colors.salmonDeep} />
            <AppText variant="small" color={colors.inkSoft}>
              Version {Constants.expoConfig?.version ?? '1.0'} · Made with love for every body
            </AppText>
          </View>
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: space.lg,
    ...shadow,
    shadowOpacity: 0.08,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.white },
  avatarText: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.salmonDeep },
  profileDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 64 + space.lg + space.md },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  pill: { borderWidth: 1.5, borderColor: colors.salmon, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 },
  footer: { alignItems: 'center', gap: space.xs, marginTop: space.sm, marginBottom: space.md },
});
