import { useState } from 'react';
import { PrefsScreen } from '@/components/PrefsScreen';
import { SettingsGroup, SettingsRow } from '@/components/SettingsRow';
import { AppText } from '@/components/ui';
import { Prefs, usePrefs } from '@/lib/prefs';
import { colors } from '@/theme';

const OPTIONS: { v: Prefs['units']; label: string; sub: string }[] = [
  { v: 'imperial', label: 'Pounds', sub: 'lb and inches' },
  { v: 'metric', label: 'Kilograms', sub: 'kg and centimetres' },
];

export default function UnitsPrefs() {
  const { draft, save, error } = usePrefs();
  const [msg, setMsg] = useState<string | null>(null);

  // Saves straight away: there is nothing else on this page to confirm.
  const pick = async (units: Prefs['units']) => {
    if (!draft || draft.units === units) return;
    setMsg(null);
    try {
      await save({ ...draft, units });
      setMsg('Saved.');
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save');
    }
  };

  return (
    <PrefsScreen title="Units of measurement" icon="tape-measure" tint="peach" intro="Used for weights, body weight and your waist." loading={!draft && !error}>
      {error ? <AppText color={colors.danger}>{error}</AppText> : null}
      {draft ? (
        <SettingsGroup>
          {OPTIONS.map((o, i) => (
            <SettingsRow
              key={o.v}
              icon={o.v === 'imperial' ? 'weight-pound' : 'weight-kilogram'}
              tint={draft.units === o.v ? 'rose' : 'peach'}
              label={o.label}
              sub={o.sub}
              checked={draft.units === o.v}
              onPress={() => pick(o.v)}
              last={i === OPTIONS.length - 1}
            />
          ))}
        </SettingsGroup>
      ) : null}
      {msg ? (
        <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
          {msg}
        </AppText>
      ) : null}
    </PrefsScreen>
  );
}
