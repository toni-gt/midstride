import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import * as Linking from 'expo-linking';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { TabScreen } from '@/components/TabScreen';
import { AppText, Button, Card, Chip, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { EQUIPMENT_LABEL } from '@/lib/library';
import { supabase } from '@/lib/supabase';
import { PENDING_EMAIL_KEY, storeGet, useOnboarding } from '@/onboarding/store';
import { colors, space } from '@/theme';

interface Prefs {
  display_name: string;
  units: 'metric' | 'imperial';
  days_per_week: number;
  minutes_pref: number;
  equipment: string[];
  life_stage: string;
  on_glp1: boolean;
  schedule_type: string;
}

// Optional "About you" answers. Kept out of onboarding so she reaches her plan faster.
const LIFE_STAGES = [
  { v: 'pre', label: 'Before menopause' },
  { v: 'peri', label: 'Perimenopause' },
  { v: 'post', label: 'After menopause' },
  { v: 'unsure', label: 'Not sure' },
];
const SCHEDULES = [
  { v: 'standard', label: 'Regular daytime' },
  { v: 'rotating', label: 'Rotating shifts' },
  { v: 'nights', label: 'Mostly nights' },
  { v: 'on_call', label: 'On call' },
];

const MINUTES = [10, 20, 30, 45, 60];
const EQUIPMENT = ['dumbbells', 'bands', 'kettlebell', 'bench', 'cable', 'machine'];

export default function SettingsTab() {
  const router = useRouter();
  const { session } = useAuth();
  const guest = !!session?.user.is_anonymous;
  const pendingEmail = storeGet(PENDING_EMAIL_KEY);
  const { reset } = useOnboarding();
  const [saved, setSaved] = useState<Prefs | null>(null);
  const [draft, setDraft] = useState<Prefs | null>(null);
  const [gymId, setGymId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([
      supabase.from('profiles').select('display_name, units, days_per_week, minutes_pref, life_stage, on_glp1, schedule_type').maybeSingle(),
      supabase.from('gym_profiles').select('id, equipment').eq('is_default', true).maybeSingle(),
    ]).then(([p, g]) => {
      if (p.error || !p.data) {
        setMsg(p.error?.message ?? 'Could not load your settings');
        return;
      }
      const prefs: Prefs = {
        display_name: (p.data.display_name as string) ?? '',
        units: p.data.units as Prefs['units'],
        days_per_week: p.data.days_per_week as number,
        minutes_pref: p.data.minutes_pref as number,
        equipment: (g.data?.equipment as string[]) ?? [],
        life_stage: (p.data.life_stage as string) ?? 'unsure',
        on_glp1: !!p.data.on_glp1,
        schedule_type: (p.data.schedule_type as string) ?? 'standard',
      };
      setGymId((g.data?.id as string) ?? null);
      setSaved(prefs);
      setDraft(prefs);
    });
  }, []);

  useFocusEffect(load);

  const planChanged =
    !!saved &&
    !!draft &&
    (saved.days_per_week !== draft.days_per_week ||
      saved.minutes_pref !== draft.minutes_pref ||
      saved.equipment.slice().sort().join() !== draft.equipment.slice().sort().join());
  const dirty =
    planChanged ||
    (!!saved &&
      !!draft &&
      (saved.display_name !== draft.display_name ||
        saved.units !== draft.units ||
        saved.life_stage !== draft.life_stage ||
        saved.on_glp1 !== draft.on_glp1 ||
        saved.schedule_type !== draft.schedule_type));

  const save = async () => {
    if (!draft || !session) return;
    setBusy(true);
    setMsg(null);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: draft.display_name.trim() || null,
          units: draft.units,
          days_per_week: draft.days_per_week,
          weekly_target: draft.days_per_week,
          minutes_pref: draft.minutes_pref,
          equipment: draft.equipment,
          life_stage: draft.life_stage,
          on_glp1: draft.on_glp1,
          schedule_type: draft.schedule_type,
        })
        .eq('id', session.user.id);
      if (error) throw error;
      if (gymId) {
        const { error: gErr } = await supabase.from('gym_profiles').update({ equipment: draft.equipment }).eq('id', gymId);
        if (gErr) throw gErr;
      }
      if (planChanged) {
        const { error: rErr } = await supabase.rpc('generate_plan');
        if (rErr) throw rErr;
      }
      setSaved(draft);
      setMsg(planChanged ? 'Saved. Your plan has been rebuilt from today.' : 'Saved.');
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    reset();
    router.replace('/welcome');
  };

  const set = (patch: Partial<Prefs>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <TabScreen title="Settings">
      {!draft ? (
        msg ? <AppText color={colors.danger}>{msg}</AppText> : <ActivityIndicator color={colors.salmonDeep} size="large" />
      ) : (
        <>
          <Card>
            <TextField
              label="Your name"
              value={draft.display_name}
              onChangeText={(t) => set({ display_name: t })}
              autoComplete="given-name"
              maxLength={40}
            />
            <AppText variant="bodyStrong" style={styles.label}>
              Units
            </AppText>
            <View style={styles.row}>
              <Chip label="Kilograms" selected={draft.units === 'metric'} onPress={() => set({ units: 'metric' })} />
              <Chip label="Pounds" selected={draft.units === 'imperial'} onPress={() => set({ units: 'imperial' })} />
            </View>
          </Card>

          <Card>
            <AppText variant="heading">Your plan</AppText>
            <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
              Changing these rebuilds your plan from today. Your history stays.
            </AppText>
            <AppText variant="bodyStrong" style={styles.label}>
              Days a week
            </AppText>
            <View style={styles.row}>
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <Chip key={d} compact label={String(d)} accessibilityLabel={`${d} day${d === 1 ? '' : 's'} a week`} selected={draft.days_per_week === d} onPress={() => set({ days_per_week: d })} />
              ))}
            </View>
            <AppText variant="bodyStrong" style={styles.label}>
              Minutes per session
            </AppText>
            <View style={styles.row}>
              {MINUTES.map((m) => (
                <Chip key={m} compact label={`${m}`} accessibilityLabel={`${m} minutes`} selected={draft.minutes_pref === m} onPress={() => set({ minutes_pref: m })} />
              ))}
            </View>
            <AppText variant="bodyStrong" style={styles.label}>
              Equipment you have
            </AppText>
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
            <AppText variant="heading">About you</AppText>
            <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
              Optional. Helps us tailor tips and future plans. Only you can see this.
            </AppText>
            <AppText variant="bodyStrong" style={styles.label}>
              Menopause stage
            </AppText>
            <View style={styles.row}>
              {LIFE_STAGES.map((o) => (
                <Chip key={o.v} label={o.label} selected={draft.life_stage === o.v} onPress={() => set({ life_stage: o.v })} />
              ))}
            </View>
            <AppText variant="bodyStrong" style={styles.label}>
              Taking a GLP-1 medication?
            </AppText>
            <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.sm }}>
              For example Ozempic, Wegovy, Mounjaro or Zepbound. We only store yes or no.
            </AppText>
            <View style={styles.row}>
              <Chip label="Yes" selected={draft.on_glp1} onPress={() => set({ on_glp1: true })} />
              <Chip label="No" selected={!draft.on_glp1} onPress={() => set({ on_glp1: false })} />
            </View>
            <AppText variant="bodyStrong" style={styles.label}>
              Work schedule
            </AppText>
            <View style={styles.row}>
              {SCHEDULES.map((o) => (
                <Chip key={o.v} label={o.label} selected={draft.schedule_type === o.v} onPress={() => set({ schedule_type: o.v })} />
              ))}
            </View>
          </Card>

          <Button label={planChanged ? 'Save and rebuild my plan' : 'Save changes'} onPress={save} loading={busy} disabled={!dirty} />
          {msg ? (
            <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.sm }}>
              {msg}
            </AppText>
          ) : null}

          <Card style={{ marginTop: space.lg }}>
            <AppText variant="heading">Account</AppText>
            {guest ? (
              pendingEmail ? (
                <>
                  <AppText color={colors.inkSoft} style={{ marginVertical: space.sm }}>
                    Confirm your email to finish saving your plan. We sent a link to {pendingEmail}.
                  </AppText>
                  <Button label="I’ve confirmed my email" variant="secondary" onPress={() => router.push({ pathname: '/check-email', params: { email: pendingEmail, mode: 'link' } })} />
                </>
              ) : (
                <>
                  <AppText color={colors.inkSoft} style={{ marginVertical: space.sm }}>
                    Your plan is saved on this phone only. Add your email so you don’t lose it if you change phones.
                  </AppText>
                  <Button label="Save my plan to an email" variant="secondary" onPress={() => router.push('/create-account')} />
                </>
              )
            ) : (
              <AppText color={colors.inkSoft} style={{ marginTop: space.xs }}>
                Signed in as {session?.user.email}
              </AppText>
            )}
          </Card>

          <Button
            label="Manage subscription"
            variant="quiet"
            onPress={() => Linking.openURL(Platform.OS === 'android' ? 'https://play.google.com/store/account/subscriptions?package=com.allbody.app' : 'https://apps.apple.com/account/subscriptions')}
          />
          <Button label="Privacy Policy" variant="quiet" onPress={() => router.push('/privacy')} />
          {!guest ? <Button label="Sign out" variant="quiet" onPress={signOut} /> : null}
          <Button label="Delete account" variant="quiet" onPress={() => router.push('/delete-account')} />
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: space.sm, marginTop: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: space.sm },
});
