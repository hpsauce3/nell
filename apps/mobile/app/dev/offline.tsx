// Development only: exp://<host>/--/dev/offline?on=1 to pretend the phone is offline, on=0 to reconnect.
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { setDevOffline } from "../../src/lib/dev-network";

export default function DevOffline() {
  const { on } = useLocalSearchParams<{ on?: string }>();
  useEffect(() => {
    if (__DEV__) setDevOffline(on === "1");
  }, [on]);
  return <Redirect href="/" />;
}
