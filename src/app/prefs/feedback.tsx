import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { HeartRating } from '@/components/HeartRating';
import { FieldLabel, PrefsScreen } from '@/components/PrefsScreen';
import { IconName, SettingsGroup, SettingsSwitch, TINTS, Tint } from '@/components/SettingsRow';
import { AppText, Brand, Button, Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { askForStoreReview, FeedbackKind, sendFeedback } from '@/lib/feedback';
import { colors, radius, space, type } from '@/theme';

const KINDS: { v: FeedbackKind; label: string; icon: IconName; tint: Tint; placeholder: string }[] = [
  { v: 'idea', label: 'An idea', icon: 'lightbulb-on-outline', tint: 'gold', placeholder: 'What would make Allbody better for you?' },
  { v: 'problem', label: 'Something’s wrong', icon: 'alert-circle-outline', tint: 'peach', placeholder: 'What happened, and on which screen?' },
  { v: 'praise', label: 'Something I love', icon: 'heart-outline', tint: 'blossom', placeholder: 'What’s working well for you?' },
  { v: 'other', label: 'Something else', icon: 'chat-outline', tint: 'lilac', placeholder: 'Tell us anything' },
];

export default function FeedbackPage() {
  const { session } = useAuth();
  const hasEmail = !!session?.user.email && !session.user.is_anonymous;
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [rating, setRating] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [contactOk, setContactOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null | undefined>(undefined);

  const current = KINDS.find((k) => k.v === kind)!;
  const canSend = message.trim().length > 0 || rating != null;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await sendFeedback({ kind, rating, message, contactOk: hasEmail && contactOk });
      setSent(rating);
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not send. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (sent !== undefined) {
    return (
      <PrefsScreen title="Send feedback" icon="email-heart-outline" tint="rose">
        <Card style={{ alignItems: 'center' }}>
          <MaterialCommunityIcons name="heart-multiple" size={44} color={colors.salmonDeep} />
          <AppText variant="title" style={{ marginTop: space.sm }}>
            Thank you!
          </AppText>
          <AppText color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.xs }}>
            We read every message. Your feedback shapes what we build next.
          </AppText>
          {sent === 5 ? (
            <>
              <AppText style={{ textAlign: 'center', marginTop: space.md }}>
                So glad you love it. Would you leave a quick review? It helps other women find Allbody.
              </AppText>
              <Button label="Leave a review" onPress={askForStoreReview} style={{ marginTop: space.md, alignSelf: 'stretch' }} />
            </>
          ) : null}
        </Card>
      </PrefsScreen>
    );
  }

  return (
    <PrefsScreen
      title="Send feedback"
      icon="email-heart-outline"
      tint="rose"
      intro="We’d love to hear from you. Every message is read by our team."
      footer={
        <>
          {error ? (
            <AppText variant="small" color={colors.danger} style={{ textAlign: 'center' }}>
              {error}
            </AppText>
          ) : null}
          <Button label="Send feedback" onPress={send} loading={busy} disabled={!canSend} />
        </>
      }
    >
      <Card>
        <AppText variant="bodyStrong" style={{ textAlign: 'center', marginBottom: space.sm }}>
          How are you enjoying <Brand name="Allbody Plus" size={type.bodyStrong.fontSize} />?
        </AppText>
        <HeartRating value={rating} onChange={setRating} />
      </Card>

      <FieldLabel>What’s it about?</FieldLabel>
      <View style={styles.kinds}>
        {KINDS.map((k) => {
          const on = k.v === kind;
          return (
            <Pressable
              key={k.v}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setKind(k.v)}
              style={[styles.kind, on && styles.kindOn]}
            >
              <MaterialCommunityIcons name={k.icon} size={22} color={on ? colors.salmonDeep : TINTS[k.tint].fg} />
              <AppText variant="small" style={{ fontWeight: '700', textAlign: 'center' }} color={on ? colors.salmonDeep : colors.ink}>
                {k.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <FieldLabel>Your message</FieldLabel>
      <TextInput
        value={message}
        onChangeText={setMessage}
        placeholder={current.placeholder}
        placeholderTextColor={colors.inkSoft}
        multiline
        maxLength={2000}
        accessibilityLabel="Your message"
        style={styles.input}
        textAlignVertical="top"
      />
      <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'right', marginTop: 4 }}>
        {message.length}/2000
      </AppText>

      {hasEmail ? (
        <SettingsGroup style={{ marginTop: space.md }}>
          <SettingsSwitch
            icon="email-outline"
            tint="sky"
            label="You can email me about this"
            sub={session?.user.email ?? undefined}
            value={contactOk}
            onChange={setContactOk}
            last
          />
        </SettingsGroup>
      ) : null}
    </PrefsScreen>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  kind: {
    flexBasis: '47%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  kindOn: { borderColor: colors.salmonDeep, backgroundColor: colors.pinkSoft },
  input: {
    minHeight: 130,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: space.md,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
});
