// One tick queue for the whole app (not per screen), persisted to the phone.
// Ticks are added here, sent in order by flush(), and retried every 30 seconds while any are waiting,
// as well as on reconnect and when the app comes back to the foreground (see your-day.ts).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { flushTicks, queueTick, type PendingTick } from "@nell/api";
import { supabase } from "./supabase";

const QUEUE_KEY = "nell.pendingTicks.v1";
const RETRY_MS = 30_000;

let queue: PendingTick[] = [];
let loaded: Promise<void> | undefined;
let flushing: Promise<void> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const flushedListeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

async function save(next: PendingTick[]) {
  queue = next;
  emit();
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
}

/** Load the saved queue once per app start. */
export function loadQueue(): Promise<void> {
  loaded ??= (async () => {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      if (raw) queue = JSON.parse(raw) as PendingTick[];
    } catch {
      queue = [];
    }
    emit();
  })();
  return loaded;
}

export function getQueue(): PendingTick[] {
  return queue;
}

export function subscribeQueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Called after a flush that reached the server, so screens can refresh. */
export function onFlushed(listener: () => void): () => void {
  flushedListeners.add(listener);
  return () => flushedListeners.delete(listener);
}

function scheduleRetry() {
  if (retryTimer || !queue.length) return;
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    void flush();
  }, RETRY_MS);
}

/** Send waiting ticks. Only one flush runs at a time; callers share it. */
export function flush(): Promise<void> {
  flushing ??= (async () => {
    try {
      await loadQueue();
      if (!queue.length) return;
      const attempted = queue;
      const left = await flushTicks(supabase, attempted);
      // Remove exactly the ticks that were sent (or refused for good); keep anything added or
      // changed while this flush was running.
      const done = attempted.filter((t) => !left.includes(t));
      await save(queue.filter((t) => !done.includes(t)));
      if (done.length) flushedListeners.forEach((l) => l());
    } finally {
      flushing = undefined;
      scheduleRetry();
    }
  })();
  return flushing;
}

export async function addTick(tick: PendingTick): Promise<void> {
  await loadQueue();
  await save(queueTick(queue, tick));
  await flush();
}
