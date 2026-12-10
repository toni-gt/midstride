import Ionicons from '@expo/vector-icons/Ionicons';
import { ProgramCover } from '@/components/ProgramCover';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Chip, shadow } from '@/components/ui';
import { Program, PROGRAMS, challengeName } from '@/lib/programs';
import { colors, radius, space } from '@/theme';

type Filter = 'all' | 'short' | 'gentle' | 'strength';

const FILTERS: { value: Filter; label: string; test: (p: Program) => boolean }[] = [
  { value: 'all', label: 'All', test: () => true },
  { value: 'short', label: '20 min or less', test: (p) => p.minutes <= 20 },
  { value: 'gentle', label: 'Gentle on joints', test: (p) => p.goal === 'move_without_pain' },
  { value: 'strength', label: 'Strength', test: (p) => p.goal === 'get_stronger' || p.goal === 'tone_up' },
];

/** Ready-made plans, tailored to her. Lives in the Exercises tab under Programs. */
export function ProgramsPanel() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const test = FILTERS.find((f) => f.value === filter)!.test;
  const shown = PROGRAMS.filter(test);
  const groups = [...new Set(shown.map((p) => p.days))].sort((a, b) => a - b);

  return (
    <>
      <View style={styles.chips}>
        {FILTERS.map((f) => (
          <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
        ))}
      </View>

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
                <ProgramCover id={p.id} height={150} style={styles.banner}>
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg },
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
