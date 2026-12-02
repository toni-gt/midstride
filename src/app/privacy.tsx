import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { AppText, withBrand } from '@/components/ui';
import { PRIVACY_SECTIONS } from '@/content/privacy';
import { colors, radius, space, type } from '@/theme';

// Readable without an account (Apple guideline 5.1.1(i)): linked from the paywall, sign-up and Settings.
export default function PrivacyPolicy() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title="Privacy Policy" fallback="/" />
      <ScrollView contentContainerStyle={styles.content}>
        <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
          The short version: we use your information only to coach you, we never sell it or use it for ads, health answers are optional where
          possible, and you can delete your account in Settings at any time.
        </AppText>
        {PRIVACY_SECTIONS.map((s) => (
          <View key={s.title} style={{ marginBottom: space.lg }}>
            <AppText variant="heading" accessibilityRole="header" style={{ marginBottom: space.sm }}>
              {withBrand(s.title, type.heading.fontSize)}
            </AppText>
            {s.blocks.map((b, i) =>
              typeof b === 'string' ? (
                <AppText key={i} style={styles.para}>
                  {withBrand(b)}
                </AppText>
              ) : 'list' in b ? (
                <View key={i} style={styles.para}>
                  {b.list.map((li) => (
                    <View key={li} style={{ flexDirection: 'row', gap: space.sm, marginBottom: 4 }}>
                      <AppText>•</AppText>
                      <AppText style={{ flex: 1 }}>{withBrand(li)}</AppText>
                    </View>
                  ))}
                </View>
              ) : (
                <View key={i} style={[styles.para, styles.table]}>
                  {b.table.slice(1).map((row) => (
                    <View key={row[0]} style={styles.row}>
                      <AppText variant="bodyStrong">{row[0]}</AppText>
                      {row.slice(1).map((cell, c) => (
                        <AppText key={c} variant="small" color={c === 0 ? colors.ink : colors.inkSoft}>
                          {b.table[0][c + 1]}: {withBrand(cell, type.small.fontSize)}
                        </AppText>
                      ))}
                    </View>
                  ))}
                </View>
              ),
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl, maxWidth: 680, width: '100%', alignSelf: 'center' },
  para: { marginBottom: space.sm },
  table: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' },
  row: { padding: space.md, borderBottomWidth: 1, borderBottomColor: colors.blush, gap: 2 },
});
