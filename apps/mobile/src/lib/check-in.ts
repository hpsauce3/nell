// The caree's morning check-in on the phone. Her answer is saved on the phone first, then sent;
// if there's no signal it's retried (every 30 s, on reconnect, on returning to the app) until it gets
// through. The server only accepts today's check-in, so an unsent answer from an earlier day is dropped.
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { getCheckinStatus, submitCheckIn, type CheckIn } from "@nell/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { onDevOfflineChange } from "./dev-network";
import { supabase } from "./supabase";
import { todayIn } from "./your-day";

const PENDING_KEY = "nell.pendingCheckIn.v1";
const RETRY_MS = 30_000;

type Pending = CheckIn & { day: string };

export interface CheckInState {
  /** undefined while loading. True once she's answered today (sent or waiting to send). */
  answered: boolean | undefined;
  /** Her answer is saved on the phone but not yet sent. */
  waiting: boolean;
  submit: (checkIn: CheckIn) => void;
}

export function useCheckIn(circleId: string | undefined, timezone: string): CheckInState {
  const day = todayIn(timezone);
  const [serverAnswered, setServerAnswered] = useState<boolean>();
  const [pending, setPending] = useState<Pending | null>(null);
  const sending = useRef(false);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      const raw = await AsyncStorage.getItem(PENDING_KEY);
      const saved = raw ? (JSON.parse(raw) as Pending) : null;
      if (saved && saved.day !== day) {
        await AsyncStorage.removeItem(PENDING_KEY);
        setPending(null);
      } else if (saved) {
        try {
          await submitCheckIn(supabase, saved);
          await AsyncStorage.removeItem(PENDING_KEY);
          setPending(null);
          setServerAnswered(true);
        } catch {
          setPending(saved);
        }
      }
      if (circleId) {
        try {
          const status = await getCheckinStatus(supabase, circleId);
          if (status) setServerAnswered(status.state === "checked_in");
        } catch {
          // offline: keep what we know
        }
      }
    } finally {
      sending.current = false;
    }
  }, [circleId, day]);

  useEffect(() => {
    void flush();
    const net = NetInfo.addEventListener((s) => {
      if (s.isConnected && s.isInternetReachable !== false) void flush();
    });
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") void flush();
    });
    const dev = onDevOfflineChange((offline) => {
      if (!offline) void flush();
    });
    const timer = setInterval(() => void flush(), RETRY_MS);
    return () => {
      net();
      app.remove();
      dev();
      clearInterval(timer);
    };
  }, [flush]);

  const submit = useCallback(
    (checkIn: CheckIn) => {
      void (async () => {
        const next: Pending = { ...checkIn, day };
        setPending(next);
        await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(next));
        await flush();
      })();
    },
    [day, flush],
  );

  const answered = pending ? true : serverAnswered;
  return { answered, waiting: !!pending, submit };
}
