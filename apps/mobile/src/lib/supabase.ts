import "react-native-url-polyfill/auto";
import "./crypto-polyfill";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createNellClient } from "@nell/api";
import { AppState } from "react-native";
import { devAwareFetch } from "./dev-network";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !publishableKey) {
  throw new Error(
    "Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
  );
}

export const supabase = createNellClient({
  url,
  publishableKey,
  storage: AsyncStorage,
  // Plain fetch in production; in development it can pretend to be offline (see dev-network.ts).
  fetch: __DEV__ ? devAwareFetch : undefined,
});

// Only refresh the session while the app is in the foreground (Supabase's React Native guidance).
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
