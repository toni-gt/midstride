import type { IslandProps } from '@/widgets/types';

// Web (and type-checking): there is no island outside the app. The phone version is island.native.ts.
export async function syncIsland(_p: Omit<IslandProps, 'resting' | 'restUntil'> | null): Promise<void> {}
export async function endIsland(): Promise<void> {}
