// The caree's day on the phone: cached for offline, with ticks queued until there's a connection.
//   - Her circle details and the last list for the day are saved, so her day opens with no signal.
//   - "Done" updates the screen at once and goes into the app-wide tick queue (tick-queue.ts),
//     which is sent in order and retried until it gets through.
//   - On reconnect or returning to the foreground: send the queue, then refresh the list.
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import {
  applyPending,
  getCareeHome,
  getDayTasks,
  watchCircleDay,
  type CareeHome,
  type DayTask,
} from "@nell/api";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { onDevOfflineChange } from "./dev-network";
import { supabase } from "./supabase";
import { addTick, flush, getQueue, loadQueue, onFlushed, subscribeQueue } from "./tick-queue";

const HOME_KEY = "nell.careeHome.v1";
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
  const [stale, setStale] = useState(false);
  const queue = useSyncExternalStore(subscribeQueue, getQueue);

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
    await flush();
    await refresh();
  }, [refresh]);

  // First load: the saved list straight away, then send anything waiting and refresh.
  useEffect(() => {
    if (!circleId) return;
    let live = true;
    void (async () => {
      const cached = await readJson<DayTask[] | undefined>(dayKey(circleId, day), undefined);
      if (live && cached) setServer((current) => current ?? cached);
      await loadQueue();
      if (live) await sync();
    })();
    return () => {
      live = false;
    };
  }, [circleId, day, sync]);

  // Live: a carer adds a task (or anyone ticks one) → refresh within a moment.
  useEffect(() => {
    if (!circleId) return;
    return watchCircleDay(supabase, circleId, () => void refresh());
  }, [circleId, refresh]);

  // Send the queue on reconnect / foreground; refresh after anything gets through.
  useEffect(() => {
    const unsubscribeNet = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) void sync();
    });
    const appState = AppState.addEventListener("change", (s) => {
      if (s === "active") void sync();
    });
    const unsubscribeFlushed = onFlushed(() => void refresh());
    // Development: "reconnecting" after pretending to be offline.
    const unsubscribeDev = onDevOfflineChange((offline) => {
      if (!offline) void sync();
    });
    return () => {
      unsubscribeNet();
      appState.remove();
      unsubscribeFlushed();
      unsubscribeDev();
    };
  }, [sync, refresh]);

  const tick = useCallback(
    (taskId: string, done: boolean) => {
      void addTick({ taskId, day, done });
    },
    [day],
  );

  return {
    tasks: server ? applyPending(server, queue, day) : undefined,
    pending: queue.length,
    stale,
    tick,
  };
}

/**
 * Her circle, names and timezone: saved on the phone so her day opens with no signal.
 * undefined while loading; null if this phone has never loaded them (and can't now).
 */
export function useCareeHome(): CareeHome | null | undefined {
  const [home, setHome] = useState<CareeHome | null>();
  useEffect(() => {
    let live = true;
    void (async () => {
      const cached = await readJson<CareeHome | null>(HOME_KEY, null);
      if (live && cached) setHome(cached);
      try {
        const fresh = await getCareeHome(supabase);
        if (!live) return;
        setHome(fresh);
        if (fresh) await AsyncStorage.setItem(HOME_KEY, JSON.stringify(fresh));
      } catch {
        if (live && !cached) setHome(null);
      }
    })();
    return () => {
      live = false;
    };
  }, []);
  return home;
}
