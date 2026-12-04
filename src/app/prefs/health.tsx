import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { PrefsScreen } from '@/components/PrefsScreen';
import { SettingsGroup, SettingsRow, SettingsSwitch } from '@/components/SettingsRow';
import { AppText, Card, withBrand } from '@/components/ui';
import { health } from '@/lib/health';
import { healthConnected, importWeightFromHealth, setHealthConnected } from '@/lib/healthSync';
import { colors, space, type } from '@/theme';

export default function HealthPrefs() {
  const name = health.name ?? (Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect');
  const [available, setAvailable] = useState<boolean | null>(null);
  const [on, setOn] = useState(healthConnected());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    health.isAvailable().then(setAvailable).catch(() => setAvailable(false));
  }, []);

  const toggle = async (v: boolean) => {
    setMsg(null);
    if (!v) {
      setHealthConnected(false);
      setOn(false);
      setMsg(`Allbody Plus will stop saving to ${name}. To remove access completely, use ${name}’s own settings.`);
      return;
    }
    setBusy(true);
    try {
      const ok = await health.connect();
      setHealthConnected(ok);
      setOn(ok);
      if (ok) {
        const kg = await importWeightFromHealth();
        setMsg(kg ? `Connected. We’ll use your weight from ${name} for calorie estimates.` : `Connected. Finished workouts will be saved to ${name}.`);
      } else {
        setMsg(`Access wasn’t allowed. You can change this in ${name}.`);
      }
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? `Could not connect to ${name}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PrefsScreen
      title={name}
      icon="heart-pulse"
      tint="blossom"
      intro={`Save your workouts and calories burned to ${name}, and use your weight from there for closer calorie estimates.`}
      loading={available === null}
    >
      {available === false ? (
        <Card tone="pink">
          <AppText>
            {Platform.OS === 'android'
              ? 'Health Connect isn’t available here. It needs the full app on Android (not Expo Go), and on older phones the Health Connect app from Google Play.'
              : Platform.OS === 'ios'
                ? 'Apple Health isn’t available here. It works in the full app on iPhone (not Expo Go).'
                : 'Health syncing works in the phone app.'}
          </AppText>
        </Card>
      ) : null}

      <SettingsGroup>
        <SettingsSwitch
          icon="heart-plus-outline"
          tint="rose"
          label={`Connect ${name}`}
          sub={on ? 'Connected' : 'Off'}
          value={on}
          onChange={toggle}
          disabled={!available || busy}
          last={!on}
        />
        {on ? <SettingsRow icon="cog-outline" tint="lilac" label={`Manage access in ${name}`} external onPress={health.openSettings} last /> : null}
      </SettingsGroup>

      <Card>
        <AppText variant="heading" style={{ marginBottom: space.xs }}>
          What we share
        </AppText>
        <AppText color={colors.inkSoft}>• We save: each finished workout and its estimated calories.</AppText>
        <AppText color={colors.inkSoft}>• We read: your most recent body weight, only to estimate calories.</AppText>
        <AppText color={colors.inkSoft}>• Nothing from {name} is used for ads or shared with anyone.</AppText>
      </Card>

      {msg ? (
        <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.sm }}>
          {withBrand(msg, type.small.fontSize)}
        </AppText>
      ) : null}
    </PrefsScreen>
  );
}
