import { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { IconBubble, IconName, Tint } from '@/components/SettingsRow';
import { AppText } from '@/components/ui';
import { colors, space } from '@/theme';

/** Layout for a Settings sub-page: back header, a friendly icon intro, content, optional footer button. */
export function PrefsScreen({
  title,
  icon,
  tint,
  intro,
  loading,
  footer,
  children,
}: {
  title: string;
  icon: IconName;
  tint: Tint;
  intro?: string;
  loading?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title={title} fallback="/settings" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <IconBubble icon={icon} tint={tint} size={48} />
            {intro ? (
              <AppText color={colors.inkSoft} style={{ flex: 1 }}>
                {intro}
              </AppText>
            ) : null}
          </View>
          {loading ? <ActivityIndicator color={colors.salmonDeep} size="large" /> : children}
        </ScrollView>
        {footer && !loading ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Small uppercase label above a block of choices. */
export function FieldLabel({ children, hint }: { children: string; hint?: string }) {
  return (
    <View style={{ marginTop: space.md, marginBottom: space.sm }}>
      <AppText variant="bodyStrong">{children}</AppText>
      {hint ? (
        <AppText variant="small" color={colors.inkSoft}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, width: '100%', maxWidth: 560, alignSelf: 'center', gap: space.sm },
});
