import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { BackHeader } from '@/components/BackHeader';
import { AppText, Button, Card, Chip, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { deletePhoto, loadPhotos, Photo, Pose, uploadPhoto } from '@/lib/history';
import { isoDate } from '@/lib/progress';
import { colors, radius, space } from '@/theme';

const POSES: { v: Pose; label: string }[] = [
  { v: 'front', label: 'Front' },
  { v: 'side', label: 'Side' },
  { v: 'back', label: 'Back' },
];

const fmt = (d: string, long = false) =>
  new Date(d + 'T12:00').toLocaleDateString(undefined, long ? { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });

export default function Photos() {
  const { session } = useAuth();
  const { before: beforeFlow } = useLocalSearchParams<{ before?: string }>();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [view, setView] = useState<'timeline' | 'compare'>('timeline');
  const [pose, setPose] = useState<Pose>('front');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState<Photo | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);

  const load = useCallback(() => {
    loadPhotos()
      .then((p) => {
        setPhotos(p);
        setMsg(null);
      })
      .catch((e) => setMsg(e?.message ?? 'Could not load your photos'));
  }, []);
  useEffect(load, [load]);

  const days = useMemo(() => [...new Set((photos ?? []).map((p) => p.taken_on))], [photos]); // newest first
  const poseDays = useMemo(() => days.filter((d) => (photos ?? []).some((p) => p.taken_on === d && p.pose === pose)), [days, photos, pose]);
  const cmpBefore = before && poseDays.includes(before) ? before : poseDays[poseDays.length - 1];
  const cmpAfter = after && poseDays.includes(after) ? after : poseDays[0];
  const find = (d: string | undefined) => (photos ?? []).find((p) => p.taken_on === d && p.pose === pose);

  const add = async (source: 'camera' | 'library') => {
    if (!session) return;
    setMsg(null);
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setMsg('Camera access is off. You can turn it on in your phone’s Settings, or choose a photo instead.');
          return;
        }
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.7 };
      const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled || !res.assets?.[0]) return;
      setBusy(true);
      const a = res.assets[0];
      await uploadPhoto(session.user.id, pose, a.uri, a.mimeType, isoDate(new Date()));
      setMsg(`${POSES.find((p) => p.v === pose)!.label} photo saved.`);
      load();
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save that photo');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!open) return;
    setBusy(true);
    try {
      await deletePhoto(open);
      setOpen(null);
      setConfirmDelete(false);
      load();
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not delete');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title="Progress photos" fallback="/progress" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.privacy}>
          <Ionicons name="lock-closed" size={18} color={colors.salmonDeep} />
          <AppText variant="small" style={{ flex: 1 }}>
            Only you can see these. They’re stored privately and never shared, not even with your cohort.
          </AppText>
        </View>

        <Card>
          <AppText variant="heading" style={{ marginBottom: beforeFlow ? 2 : space.sm }}>
            {beforeFlow ? 'Your Before photos 📸' : 'Add today’s photo'}
          </AppText>
          {beforeFlow ? (
            <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.sm }}>
              Take one from the front, one from the side and one from the back. Pick the pose, then tap Take photo.
            </AppText>
          ) : null}
          <View style={styles.row}>
            {POSES.map((p) => (
              <Chip key={p.v} label={p.label} selected={pose === p.v} onPress={() => setPose(p.v)} />
            ))}
          </View>
          <AppText variant="small" color={colors.inkSoft} style={{ marginVertical: space.sm }}>
            Tip: same spot, same light and similar clothes each time make changes easier to see.
          </AppText>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {Platform.OS !== 'web' ? <Button label="Take photo" onPress={() => add('camera')} loading={busy} style={{ flex: 1 }} /> : null}
            <Button label="Choose photo" variant={Platform.OS !== 'web' ? 'secondary' : 'primary'} onPress={() => add('library')} disabled={busy} style={{ flex: 1 }} />
          </View>
          {msg ? (
            <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }} accessibilityLiveRegion="polite">
              {msg}
            </AppText>
          ) : null}
        </Card>

        {photos === null ? (
          <ActivityIndicator color={colors.salmonDeep} size="large" />
        ) : photos.length === 0 ? (
          <AppText color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.md }}>
            No photos yet. Your first ones become your “before”.
          </AppText>
        ) : (
          <>
            <Segmented
              options={[
                { value: 'timeline', label: 'Timeline' },
                { value: 'compare', label: 'Compare' },
              ]}
              value={view}
              onChange={setView}
            />
            <View style={{ height: space.md }} />
            {view === 'timeline' ? (
              days.map((d) => (
                <View key={d} style={{ marginBottom: space.md }}>
                  <AppText variant="bodyStrong" style={{ marginBottom: space.xs }}>
                    {fmt(d, true)}
                  </AppText>
                  <View style={styles.row}>
                    {POSES.map((p) => {
                      const ph = photos.find((x) => x.taken_on === d && x.pose === p.v);
                      return ph ? (
                        <Pressable key={p.v} accessibilityRole="button" accessibilityLabel={`${p.label} photo, ${fmt(d, true)}`} onPress={() => setOpen(ph)} style={{ flex: 1 }}>
                          <Image source={{ uri: ph.url }} style={styles.thumb} contentFit="cover" />
                          <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
                            {p.label}
                          </AppText>
                        </Pressable>
                      ) : (
                        <View key={p.v} style={{ flex: 1 }}>
                          <View style={[styles.thumb, styles.empty]}>
                            <Ionicons name="image-outline" size={22} color={colors.border} />
                          </View>
                          <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
                            {p.label}
                          </AppText>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))
            ) : (
              <>
                <View style={[styles.row, { marginBottom: space.md }]}>
                  {POSES.map((p) => (
                    <Chip key={p.v} label={p.label} selected={pose === p.v} onPress={() => setPose(p.v)} />
                  ))}
                </View>
                {poseDays.length < 2 ? (
                  <AppText color={colors.inkSoft}>Add {POSES.find((p) => p.v === pose)!.label.toLowerCase()} photos on two different days to compare them.</AppText>
                ) : (
                  <>
                    <View style={[styles.row, { alignItems: 'flex-start' }]}>
                      {[
                        { label: 'Before', day: cmpBefore, set: setBefore },
                        { label: 'After', day: cmpAfter, set: setAfter },
                      ].map((c) => (
                        <View key={c.label} style={{ flex: 1 }}>
                          <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
                            {c.label.toUpperCase()}
                          </AppText>
                          <AppText variant="bodyStrong" style={{ marginBottom: space.xs }}>
                            {fmt(c.day!)}
                          </AppText>
                          <Image source={{ uri: find(c.day)?.url }} style={[styles.thumb, { borderRadius: radius.lg }]} contentFit="cover" accessibilityLabel={`${c.label} photo, ${fmt(c.day!, true)}`} />
                        </View>
                      ))}
                    </View>
                    <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.md, marginBottom: space.xs }}>
                      Choose dates
                    </AppText>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                      {poseDays.map((d) => (
                        <Chip
                          key={d}
                          label={fmt(d)}
                          selected={d === cmpBefore || d === cmpAfter}
                          onPress={() => (d < (cmpAfter ?? '') ? setBefore(d) : setAfter(d))}
                          accessibilityLabel={`${fmt(d, true)}${d === cmpBefore ? ', before' : d === cmpAfter ? ', after' : ''}`}
                        />
                      ))}
                    </ScrollView>
                    <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.xs }}>
                      Tap an earlier date to change “before”, a later one to change “after”.
                    </AppText>
                  </>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={styles.viewer}>
          <SafeAreaView style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="bodyStrong" color={colors.light}>
                {open ? `${POSES.find((p) => p.v === open.pose)!.label} · ${fmt(open.taken_on, true)}` : ''}
              </AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { setOpen(null); setConfirmDelete(false); }} style={styles.close} hitSlop={8}>
                <Ionicons name="close" size={24} color={colors.white} />
              </Pressable>
            </View>
            {open ? <Image source={{ uri: open.url }} style={{ flex: 1, marginVertical: space.md, borderRadius: radius.lg }} contentFit="contain" /> : null}
            {confirmDelete ? (
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Button label="Keep it" variant="secondary" onPress={() => setConfirmDelete(false)} style={{ flex: 1 }} />
                <Button label="Delete photo" onPress={remove} loading={busy} style={{ flex: 1, backgroundColor: colors.danger }} />
              </View>
            ) : (
              <Button label="Delete this photo" variant="secondary" onPress={() => setConfirmDelete(true)} />
            )}
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  privacy: { flexDirection: 'row', gap: space.sm, alignItems: 'center', backgroundColor: colors.pinkSoft, borderRadius: radius.lg, padding: space.md, marginBottom: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  thumb: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.pinkSoft, marginBottom: 4 },
  empty: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.border, backgroundColor: 'transparent' },
  viewer: { flex: 1, backgroundColor: 'rgba(30,18,16,0.92)' },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
});
