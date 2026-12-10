import Ionicons from '@expo/vector-icons/Ionicons';
import { ProgramCover } from '@/components/ProgramCover';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Chip, shadow } from '@/components/ui';
import { Program, PROGRAMS, TRACKS, Track, challengeName } from '@/lib/programs';
import { colors, radius, space } from '@/theme';

/** Workout types she has picked; none picked means all. */
interface Filters {
  tracks: Track[];
}
const EMPTY: Filters = { tracks: [] };

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function matches(p: Program, f: Filters) {
  return f.tracks.length === 0 || (p.track != null && f.tracks.includes(p.track));
}

const countOf = (f: Filters) => f.tracks.length;

/** The 21 challenges (three tracks, 1 to 7 days a week), tailored to her. */
export function ProgramsPanel() {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>(EMPTY);

  const shown = useMemo(() => PROGRAMS.filter((p) => matches(p, filters)), [filters]);
  const groups = [...new Set(shown.map((p) => p.days))].sort((a, b) => a - b);
  const active = countOf(filters);

  return (
    <>
      {/* One swipeable row of workout types. Tapping filters the list straight away; several can be on at once. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chips}>
        <Chip label="All" selected={active === 0} onPress={() => setFilters(EMPTY)} />
        {TRACKS.map((t) => (
          <Chip
            key={t.value}
            label={t.label}
            selected={filters.tracks.includes(t.value)}
            onPress={() => setFilters((f) => ({ ...f, tracks: toggle(f.tracks, t.value) }))}
          />
        ))}
      </ScrollView>

      {groups.map((days) => (
        <View key={days} style={{ marginBottom: space.md }}>
          <AppText variant="heading" style={{ marginBottom: space.sm }}>
            {days} day{days === 1 ? '' : 's'} a week
          </AppText>
          {shown
            .filter((p) => p.days === days)
            .map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`${challengeName(p)}: ${p.name}. ${p.goalLabel}. ${p.days} days a week, ${p.minutes} minutes a session.`}
                onPress={() => router.push({ pathname: '/program/[id]', params: { id: p.id } })}
                style={({ pressed }) => [styles.card, shadow, pressed && { opacity: 0.9 }]}
              >
                <ProgramCover id={p.cover ?? p.id} height={150} style={styles.banner}>
                  <AppText style={styles.goal}>{p.goalLabel}</AppText>
                  <View style={styles.badges}>
                    <View style={styles.badge}>
                      <Ionicons name="time-outline" size={14} color={colors.ink} />
                      <AppText style={styles.badgeText}>{p.minutes} min</AppText>
                    </View>
                    <View style={styles.badge}>
                      <Ionicons name="calendar-outline" size={14} color={colors.ink} />
                      <AppText style={styles.badgeText}>{p.days}× a week</AppText>
                    </View>
                  </View>
                </ProgramCover>
                <View style={{ padding: space.md }}>
                  {/* Headline is the challenge length; the program's own name sits under it. */}
                  <AppText variant="title">{challengeName(p)}</AppText>
                  <AppText variant="bodyStrong" color={colors.salmonDeep} style={{ marginBottom: 2 }}>
                    {p.name}
                  </AppText>
                  <AppText variant="small" color={colors.inkSoft}>
                    {p.blurb}
                  </AppText>
                </View>
              </Pressable>
            ))}
        </View>
      ))}

    </>
  );
}

const styles = StyleSheet.create({
  chipScroll: { marginHorizontal: -space.lg, marginBottom: space.lg, flexGrow: 0 },
  chips: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg, alignItems: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, marginBottom: space.md },
  banner: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, padding: space.md, justifyContent: 'space-between' },
  goal: { fontSize: 24, lineHeight: 30, fontWeight: '900', fontStyle: 'italic', color: colors.ink },
  badges: { flexDirection: 'row', gap: space.sm },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(42,28,25,0.9)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
});
