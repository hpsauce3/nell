// The caree's day on the phone: cached for offline, with ticks queued until there's a connection.
//   - The last list for the day is saved, so the phone shows her day even with no signal.
//   - "Done" updates the screen at once, is saved to a queue, then sent; the queue survives restarts.
//   - When the phone reconnects (or comes back to the foreground) the queue is sent, then the list refreshed.
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import {
  applyPending,
  flushTicks,
  getDayTasks,
  queueTick,
  type DayTask,
  type PendingTick,
} from "@nell/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { supabase } from "./supabase";

const QUEUE_KEY = "nell.pendingTicks.v1";
const dayKey = (circleId: string, day: string) => `nell.day.v1.${circleId}.${day}`;

/** Today's date (YYYY-MM-DD) in the circle's timezone. */
export function todayIn(timezone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export interface YourDay {
  /** undefined while the first load is in progress. */
  tasks: DayTask[] | undefined;
  /** Ticks waiting to be sent. */
  pending: number;
  /** The last refresh failed; the list shown is the saved copy. */
  stale: boolean;
  tick: (taskId: string, done: boolean) => void;
}

export function useYourDay(circleId: string | undefined, timezone: string): YourDay {
  const day = todayIn(timezone);
  const [server, setServer] = useState<DayTask[]>();
  const [queue, setQueue] = useState<PendingTick[]>([]);
  const [stale, setStale] = useState(false);
  const flushing = useRef(false);
  const queueRef = useRef<PendingTick[]>([]);

  const saveQueue = useCallback(async (next: PendingTick[]) => {
    queueRef.current = next;
    setQueue(next);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  }, []);

  const refresh = useCallback(async () => {
    if (!circleId) return;
    try {
      const tasks = await getDayTasks(supabase, circleId, day);
      setServer(tasks);
      setStale(false);
      await AsyncStorage.setItem(dayKey(circleId, day), JSON.stringify(tasks));
    } catch {
      setStale(true);
    }
  }, [circleId, day]);

  const sync = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      if (queueRef.current.length) {
        const left = await flushTicks(supabase, queueRef.current);
        await saveQueue(left);
      }
      await refresh();
    } finally {
      flushing.current = false;
    }
  }, [refresh, saveQueue]);

  // First load: saved list and queue straight away, then the server.
  useEffect(() => {
    if (!circleId) return;
    let live = true;
    void (async () => {
      const [cached, savedQueue] = await Promise.all([
        readJson<DayTask[] | undefined>(dayKey(circleId, day), undefined),
        readJson<PendingTick[]>(QUEUE_KEY, []),
      ]);
      if (!live) return;
      if (cached) setServer((current) => current ?? cached);
      queueRef.current = savedQueue;
      setQueue(savedQueue);
      await sync();
    })();
    return () => {
      live = false;
    };
  }, [circleId, day, sync]);

  // Send the queue when the phone comes back online or back to the foreground.
  useEffect(() => {
    const unsubscribeNet = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) void sync();
    });
    const appState = AppState.addEventListener("change", (s) => {
      if (s === "active") void sync();
    });
    return () => {
      unsubscribeNet();
      appState.remove();
    };
  }, [sync]);

  const tick = useCallback(
    (taskId: string, done: boolean) => {
      void (async () => {
        await saveQueue(queueTick(queueRef.current, { taskId, day, done }));
        await sync();
      })();
    },
    [day, saveQueue, sync],
  );

  return {
    tasks: server ? applyPending(server, queue, day) : undefined,
    pending: queue.length,
    stale,
    tick,
  };
}
