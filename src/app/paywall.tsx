import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { loadProfile } from '@/lib/profile';
import { PLAN_CHOICE_KEY } from '@/onboarding/store';
import { colors, radius, space } from '@/theme';

// Soft paywall: she has already seen her plan; she can always continue free.
// Billing (RevenueCat) is wired up in build step 6; for now both choices continue to Home.

const PRICES = {
  CA: { monthly: 'CA$14.99 / month', yearly: 'CA$99 / year', perMonth: 'CA$8.25 / month' },
  US: { monthly: 'US$11.99 / month', yearly: 'US$79 / year', perMonth: 'US$6.58 / month' },
};

export default function Paywall() {
  const router = useRouter();
  const [country, setCountry] = useState<'CA' | 'US'>('CA');
  const [period, setPeriod] = useState<'yearly' | 'monthly'>('yearly');

  useEffect(() => {
    loadProfile().then((p) => {
      if (p?.country === 'US') setCountry('US');
    });
  }, []);

  const price = PRICES[country];
  const choose = (choice: 'trial' | 'free') => {
    try {
      globalThis.localStorage?.setItem(PLAN_CHOICE_KEY, JSON.stringify({ choice, period, at: new Date().toISOString() }));
    } catch {}
    router.replace('/workout');
  };

  return (
    <Screen
      footer={
        <>
          <Button label="Start my 14-day free trial" onPress={() => choose('trial')} />
          <Button label="Continue with the free plan" variant="quiet" onPress={() => choose('free')} />
        </>
      }
    >
      <AppText variant="title" accessibilityRole="header">
        Try everything free for 14 days
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        No charge today. We’ll remind you 3 days before your trial ends, and you can cancel in two taps.
      </AppText>

      <View accessibilityRole="radiogroup" style={{ gap: space.sm, marginBottom: space.lg }}>
        <PriceOption
          selected={period === 'yearly'}
          onPress={() => setPeriod('yearly')}
          title="Yearly"
          price={price.yearly}
          note={`Just ${price.perMonth}`}
          badge="Best value"
        />
        <PriceOption selected={period === 'monthly'} onPress={() => setPeriod('monthly')} title="Monthly" price={price.monthly} />
      </View>

      <Card tone="pink">
        <AppText variant="heading" style={{ marginBottom: space.sm }}>
          Premium includes
        </AppText>
        {[
          'Your full adaptive plan at 10, 20, 30, 45 or 60 minutes',
          'Automatic weight changes after every workout',
          'GLP-1 muscle protection and protein tracking',
          'Your small group of women at the same stage, plus a weekly live class',
          'Progress charts, personal records and body measurements',
        ].map((t) => (
          <View key={t} style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
            <AppText color={colors.salmonDeep} style={{ fontWeight: '700' }}>
              ✓
            </AppText>
            <AppText style={{ flex: 1 }}>{t}</AppText>
          </View>
        ))}
      </Card>
      <AppText variant="small" color={colors.inkSoft}>
        The free plan always includes a daily 10-minute workout, exercise swaps and your daily check-in.
      </AppText>
      <AppText variant="small" color={colors.warning} style={{ marginTop: space.md }}>
        Test version: payments are not connected yet, so nothing will be charged.
      </AppText>
    </Screen>
  );
}

function PriceOption({
  selected,
  onPress,
  title,
  price,
  note,
  badge,
}: {
  selected: boolean;
  onPress: () => void;
  title: string;
  price: string;
  note?: string;
  badge?: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}, ${price}${note ? `, ${note}` : ''}`}
      onPress={onPress}
      style={{
        borderWidth: 2,
        borderColor: selected ? colors.salmonDeep : colors.border,
        backgroundColor: selected ? colors.pinkSoft : colors.surface,
        borderRadius: radius.lg,
        padding: space.md,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <AppText variant="bodyStrong">{title}</AppText>
          {badge ? (
            <View style={{ backgroundColor: colors.salmonDeep, borderRadius: radius.pill, paddingHorizontal: space.sm }}>
              <AppText variant="small" color={colors.white} style={{ fontWeight: '600' }}>
                {badge}
              </AppText>
            </View>
          ) : null}
        </View>
        {note ? (
          <AppText variant="small" color={colors.inkSoft}>
            {note}
          </AppText>
        ) : null}
      </View>
      <AppText variant="bodyStrong">{price}</AppText>
    </Pressable>
  );
}
