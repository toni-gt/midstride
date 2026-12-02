import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { AppText, withBrand } from '@/components/ui';
import type { Section } from '@/content/privacy';
import { colors, radius, space, type } from '@/theme';

/** A legal page (privacy policy, terms): a short plain-language summary, then numbered sections. */
export function PolicyView({ title, summary, sections }: { title: string; summary: string; sections: Section[] }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title={title} fallback="/" />
      <ScrollView contentContainerStyle={styles.content}>
        <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
          {withBrand(summary)}
        </AppText>
        {sections.map((s) => (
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
