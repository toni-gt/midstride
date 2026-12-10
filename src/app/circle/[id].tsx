import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { Sheet } from '@/components/Sheet';
import { AppText, Button, Card, shadow } from '@/components/ui';
import {
  circleError,
  CircleMember,
  circleView,
  CircleView,
  INVITE_REWARD,
  inviteMessage,
  leaveCircle,
  markCheersSeen,
  MAX_CIRCLE,
  sendCheer,
} from '@/lib/engagement';
import { colors, radius, space } from '@/theme';

/** One circle: everyone's week, cheers and nudges, the circle streak, and the invite code. */
export default function CircleScreen() {
  const { id, invite } = useLocalSearchParams<{ id: string; invite?: string }>();
  return <CircleDetail id={id} invite={!!invite} />;
}

/**
 * The circle itself. As its own screen it has a back button; `embedded` drops that so the
 * My Circle tab can show it under its own title, and `onLeft` lets the tab refresh after she leaves.
 */
export function CircleDetail({
  id,
  invite,
  embedded,
  onLeft,
  inviteOpen: inviteOpenProp,
  onInviteOpenChange,
  onHasRoom,
}: {
  id: string;
  invite?: boolean;
  embedded?: boolean;
  onLeft?: () => void;
  /** Embedded in the tab, the tab's floating + button opens the invite, so the tab holds this state. */
  inviteOpen?: boolean;
  onInviteOpenChange?: (open: boolean) => void;
  /** Tells the tab whether the circle still has room, so it only shows the + while it does. */
  onHasRoom?: (room: boolean) => void;
}) {
  const router = useRouter();
  const [c, setC] = useState<CircleView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [showStreakInfo, setShowStreakInfo] = useState(false);
  // Right after creating a circle the invite pops up by itself; after that it sits behind the + button.
  const [inviteOpenOwn, setInviteOpenOwn] = useState(!!invite);
  const inviteOpen = inviteOpenProp ?? inviteOpenOwn;
  const setInviteOpen = (open: boolean) => (onInviteOpenChange ? onInviteOpenChange(open) : setInviteOpenOwn(open));
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    circleView(id)
      .then((v) => {
        setC(v);
        onHasRoom?.(v.members.length < MAX_CIRCLE);
        if (v.cheers.some((x) => x.new)) markCheersSeen();
      })
      .catch((e) => setError(circleError(e)));
  }, [id, onHasRoom]);

  useFocusEffect(load);

  const share = () => {
    if (!c) return;
    Share.share({ message: inviteMessage(c.name, c.code) }).catch(() => {});
  };

  const copyCode = async () => {
    if (!c) return;
    await Clipboard.setStringAsync(c.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const cheer = async (m: CircleMember, kind: 'cheer' | 'nudge') => {
    try {
      await sendCheer(id, m.user_id, kind);
      setToast(kind === 'cheer' ? `Cheer sent to ${m.name} 🎉` : `${m.name} got your nudge 👋`);
      load();
    } catch (e) {
      setToast(circleError(e));
    }
  };

  const leave = async () => {
    try {
      await leaveCircle(id);
      setLeaving(false);
      if (onLeft) onLeft();
      else router.replace('/circle');
    } catch (e) {
      setError(circleError(e));
    }
  };

  return (
    <Frame embedded={embedded}>
      {embedded ? null : <BackHeader title={c?.name ?? 'Circle'} fallback="/circle" />}
      {!c && !error ? <ActivityIndicator color={colors.salmonDeep} style={{ marginTop: space.xl }} /> : null}
      {error ? (
        <AppText color={colors.danger} style={{ padding: space.lg }}>
          {error}
        </AppText>
      ) : null}
      {c ? (
        <Body embedded={embedded}>
          {/* Slim streak line; the explanation sits behind the info icon. */}
          <View style={styles.streakLine}>
            <Ionicons name="flame" size={18} color={colors.salmonDeep} />
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {c.streak > 0 ? `${c.streak}-week circle streak` : 'Circle streak'}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showStreakInfo ? 'Hide circle streak info' : 'About the circle streak'}
              accessibilityState={{ expanded: showStreakInfo }}
              onPress={() => setShowStreakInfo((v) => !v)}
              hitSlop={10}
              style={styles.infoBtn}
            >
              <Ionicons name={showStreakInfo ? 'information-circle' : 'information-circle-outline'} size={22} color={colors.salmonDeep} />
            </Pressable>
          </View>
          {showStreakInfo ? (
            <Card tone="pink">
              <AppText variant="small" color={colors.inkSoft}>
                Your circle streak grows each week everyone keeps their promise. Paused weeks are fine.
              </AppText>
            </Card>
          ) : null}

          {c.members.map((m) => (
            <View key={m.user_id} style={[styles.member, shadow]}>
              <View style={[styles.avatar, m.me && { backgroundColor: colors.salmonDeep }]}>
                <AppText variant="bodyStrong" color={m.me ? colors.white : colors.salmonDeep}>
                  {m.name.slice(0, 1).toUpperCase()}
                </AppText>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="bodyStrong">
                  {m.me ? 'You' : m.name}
                  {m.weeks > 0 ? <AppText variant="small" color={colors.inkSoft}>{`  🔥 ${m.weeks}`}</AppText> : null}
                </AppText>
                {m.paused ? (
                  <AppText variant="small" color={colors.inkSoft}>
                    Taking a pause this week
                  </AppText>
                ) : (
                  <View style={styles.dots} accessibilityLabel={`${m.done} of ${m.target} days this week`}>
                    {Array.from({ length: Math.max(m.target, m.done) }, (_, i) => (
                      <View key={i} style={[styles.dot, i < m.done && styles.dotOn]} />
                    ))}
                    <AppText variant="small" color={m.kept ? colors.success : colors.inkSoft} style={{ marginLeft: 4 }}>
                      {m.kept ? 'Promise kept' : `${m.done}/${m.target}`}
                    </AppText>
                  </View>
                )}
              </View>
              {!m.me ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Cheer ${m.name} on`}
                    disabled={m.cheered_today}
                    onPress={() => cheer(m, 'cheer')}
                    style={[styles.react, m.cheered_today && { opacity: 0.4 }]}
                  >
                    <AppText style={{ fontSize: 20 }}>🎉</AppText>
                  </Pressable>
                  {!m.kept && !m.paused ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Nudge ${m.name}`}
                      disabled={m.cheered_today}
                      onPress={() => cheer(m, 'nudge')}
                      style={[styles.react, m.cheered_today && { opacity: 0.4 }]}
                    >
                      <AppText style={{ fontSize: 20 }}>👋</AppText>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          ))}

          {toast ? (
            <AppText variant="small" color={colors.salmonDeep} accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>
              {toast}
            </AppText>
          ) : null}


          {c.cheers.length ? (
            <Card>
              <AppText variant="heading" style={{ marginBottom: space.sm }}>
                For you this week
              </AppText>
              {c.cheers.map((x, i) => (
                <AppText key={i} style={{ marginBottom: 4 }}>
                  {x.kind === 'cheer' ? '🎉' : '👋'} {x.from} {x.kind === 'cheer' ? 'cheered you on' : 'nudged you'} ·{' '}
                  <AppText variant="small" color={colors.inkSoft}>
                    {new Date(x.at).toLocaleDateString(undefined, { weekday: 'short' })}
                  </AppText>
                </AppText>
              ))}
            </Card>
          ) : null}

          <Button label="Leave circle" variant="quiet" onPress={() => setLeaving(true)} />
        </Body>
      ) : null}

      {!embedded && c && c.members.length < MAX_CIRCLE ? (
        <View pointerEvents="box-none" style={styles.fabWrap}>
          <InviteFab onPress={() => setInviteOpen(true)} />
        </View>
      ) : null}
      <Sheet visible={inviteOpen && !!c} onClose={() => setInviteOpen(false)} title={invite ? 'Your circle is ready. Invite your people!' : 'Invite your people'}>
        {c ? (
          <View style={{ gap: space.md }}>
            <AppText variant="small" color={colors.inkSoft}>
              {MAX_CIRCLE - c.members.length} spot{MAX_CIRCLE - c.members.length === 1 ? '' : 's'} left. Friends join with this code:
            </AppText>
            <View style={styles.codeRow}>
              <AppText style={styles.code} accessibilityLabel={`Code ${c.code.split('').join(' ')}`} selectable>
                {c.code}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copied ? 'Code copied' : 'Copy code'}
                onPress={copyCode}
                hitSlop={8}
                style={({ pressed }) => [styles.copyBtn, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={22} color={colors.salmonDeep} />
              </Pressable>
            </View>
            {copied ? (
              <AppText variant="small" color={colors.success} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
                Copied. Paste it in a text to a friend.
              </AppText>
            ) : null}
            <Button label="Send an invite" onPress={share} />
            <AppText variant="small" color={colors.inkSoft}>
              {INVITE_REWARD}
            </AppText>
          </View>
        ) : null}
      </Sheet>
      <Sheet visible={leaving} onClose={() => setLeaving(false)} title={`Leave ${c?.name ?? 'this circle'}?`}>
        <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
          Your friends will no longer see your week, and you won’t see theirs. You can rejoin with the code.
        </AppText>
        <Button label="Leave circle" onPress={leave} />
        <Button label="Stay" variant="quiet" onPress={() => setLeaving(false)} style={{ marginTop: space.sm }} />
      </Sheet>
    </Frame>
  );
}

/** Round floating + that opens the invite pop-up. Used here and by the My Circle tab. */
export function InviteFab({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Invite friends to your circle"
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.fab, shadow, pressed && { backgroundColor: colors.salmonPressed, transform: [{ scale: 0.96 }] }]}
    >
      <Ionicons name="add" size={34} color={colors.white} />
    </Pressable>
  );
}

function Frame({ embedded, children }: { embedded?: boolean; children: ReactNode }) {
  if (embedded) return <>{children}</>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      {children}
    </SafeAreaView>
  );
}

function Body({ embedded, children }: { embedded?: boolean; children: ReactNode }) {
  if (embedded) return <View style={{ gap: space.md }}>{children}</View>;
  return <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>;
}

const styles = StyleSheet.create({
  body: { padding: space.lg, paddingTop: space.sm, gap: space.md, maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: space.xxl },
  streakLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 4 },
  infoBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  member: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.salmon },
  dotOn: { backgroundColor: colors.salmonDeep, borderColor: colors.salmonDeep },
  react: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.blush, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  // lineHeight must fit the 34px digits: the body text's own lineHeight cut the top half of the code off on iPhone.
  code: { fontSize: 34, lineHeight: 44, fontWeight: '800', letterSpacing: 6, color: colors.ink, textAlign: 'center' },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingVertical: space.md },
  copyBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  fab: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.salmonDeep, alignItems: 'center', justifyContent: 'center' },
  fabWrap: { position: 'absolute', right: space.lg, bottom: space.xl },
});
