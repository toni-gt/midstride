/**
 * Saves changes in the background, in order, so nothing she does ever waits on the network.
 *
 * Each change is queued here, kept on the phone, and sent straight away. If it can't be sent
 * (no signal, server busy), it stays queued and is retried: every 20 seconds while something is
 * waiting, whenever the app comes back to the screen, and when it goes to the background.
 * Changes are sent one at a time in the order she made them, so a set never arrives before its workout.
 */
import { randomUUID } from 'expo-crypto';
import { AppState } from 'react-native';

import { storeGet, storeSet } from '@/onboarding/store';
import { supabase } from './supabase';

type Row = Record<string, unknown>;
type Match = Record<string, string | number | boolean>;

export type OutboxOp =
  // Insert a row whose id the app already chose; sending it twice is harmless.
  | { kind: 'insert'; table: string; row: Row }
  | { kind: 'update'; table: string; patch: Row; match: Match }
  | { kind: 'delete'; table: string; match: Match }
  | { kind: 'upsert'; table: string; row: Row; onConflict: string }
  // A server step that must run after the changes before it (finishing a workout).
  | { kind: 'rpc'; fn: string; args: Row };

type Queued = OutboxOp & { qid: string; userId: string; tries: number };

const KEY = 'allbody.outbox.v1';
const RETRY_MS = 20_000;

let queue: Queued[] = load();
let running: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(pending: number) => void>();

function load(): Queued[] {
  try {
    return JSON.parse(storeGet(KEY) ?? '[]') as Queued[];
  } catch {
    return [];
  }
}

function persist() {
  storeSet(KEY, queue.length ? JSON.stringify(queue) : null);
  listeners.forEach((fn) => fn(queue.length));
}

/** A new id for a row the app creates, so the screen can use it before the server has it. */
export function newId(): string {
  return randomUUID();
}

/** Queue a change for the signed-in member and start sending. Returns immediately. */
export function enqueue(userId: string, op: OutboxOp) {
  queue.push({ ...op, qid: newId(), userId, tries: 0 });
  persist();
  void flush();
}

/** How many changes are still waiting to be sent. */
export function pendingCount(): number {
  return queue.length;
}

export function onPendingChange(fn: (pending: number) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function send(op: Queued): Promise<void> {
  let res: { error: { code?: string; message: string } | null };
  if (op.kind === 'rpc') {
    res = await supabase.rpc(op.fn, op.args);
    if (res.error) throw res.error;
    return;
  }
  const t = supabase.from(op.table);
  switch (op.kind) {
    case 'insert':
      res = await t.upsert(op.row, { onConflict: 'id', ignoreDuplicates: true });
      break;
    case 'update':
      res = await t.update(op.patch).match(op.match);
      break;
    case 'delete':
      res = await t.delete().match(op.match);
      break;
    case 'upsert':
      res = await t.upsert(op.row, { onConflict: op.onConflict });
      break;
  }
  if (res.error) throw res.error;
}

/** Is this a problem that retrying later can fix (connection, server), rather than a rejected change? */
function retryable(e: unknown): boolean {
  const err = e as { code?: string; message?: string; status?: number };
  const msg = (err?.message ?? '').toLowerCase();
  if (!err?.code) return true; // network failures have no database code
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('timeout')) return true;
  // JWT expired / server errors: try again once the session refreshes.
  return err.code === 'PGRST301' || err.code === 'PGRST303' || err.code.startsWith('5') || err.code === '57014';
}

/** Send everything waiting, in order. Resolves when the queue is empty or sending must wait. */
export function flush(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const { data } = await supabase.auth.getSession();
    const me = data.session?.user.id;
    while (queue.length) {
      const op = queue[0];
      if (op.userId !== me) {
        // Belongs to someone who signed out on this phone: wait until they sign back in.
        if (!me) break;
        const rest = queue.slice(1);
        if (rest.every((q) => q.userId !== me)) break;
        queue = [...rest, op]; // let the current member's changes go first
        persist();
        continue;
      }
      try {
        await send(op);
        queue.shift();
        persist();
      } catch (e) {
        if (retryable(e) && op.tries < 50) {
          op.tries += 1;
          persist();
          break; // keep the order: try again later from this change
        }
        // The server refused this change outright (for example, the row no longer exists): drop it.
        console.warn('Dropped a change the server refused', op.kind, op.kind === 'rpc' ? op.fn : op.table, e);
        queue.shift();
        persist();
      }
    }
  })().finally(() => {
    running = null;
    schedule();
  });
  return running;
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = queue.length ? setTimeout(() => void flush(), RETRY_MS) : null;
}

// Send whenever the app opens, comes back, or goes to the background.
AppState.addEventListener('change', (s) => {
  if (s === 'active' || s === 'background' || s === 'inactive') void flush();
});
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') void flush();
});
if (queue.length) void flush();
