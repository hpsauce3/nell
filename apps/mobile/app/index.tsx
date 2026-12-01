// Decides where to start:
//   paired caree phone → her day (caree mode)
//   carer → sign in → set up a circle → that circle's Today
//   a phone that signed in anonymously but never finished pairing → signed out, back to the start
import { getMyCircles, isCareeDevice, type MyCircle } from "@nell/api";
import { carer } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button } from "@nell/ui/native";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Screen } from "../src/components/Screen";
import { useSession } from "../src/lib/session";
import { supabase } from "../src/lib/supabase";

type Loaded = { userId: string; circles: MyCircle[] } | { userId: string; failed: true };

export default function Start() {
  const session = useSession();
  const device = isCareeDevice(session);
  const strayAnonymous = !!session?.user.is_anonymous && !device;
  const userId = session && !device && !strayAnonymous ? session.user.id : undefined;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    getMyCircles(supabase)
      .then((circles) => live && setLoaded({ userId, circles }))
      .catch(() => live && setLoaded({ userId, failed: true }));
    return () => {
      live = false;
    };
  }, [userId, attempt]);

  useEffect(() => {
    if (strayAnonymous) void supabase.auth.signOut({ scope: "local" });
  }, [strayAnonymous]);

  if (device) return <Redirect href="/caree" />;
  if (session === null) return <Redirect href="/sign-in" />;

  // Ignore results that belong to a previous user.
  const current = loaded && loaded.userId === userId ? loaded : null;
  if (current && "failed" in current) {
    return (
      <Screen mode="carer">
        <Body>{carer.setup.failed}</Body>
        <Button
          label={carer.callback.tryAgain}
          onPress={() => {
            setLoaded(null);
            setAttempt((n) => n + 1);
          }}
        />
      </Screen>
    );
  }
  if (!current) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.ground,
        }}
      >
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }
  const first = current.circles[0];
  if (!first) return <Redirect href="/setup" />;
  return <Redirect href={`/carer/${first.circleId}`} />;
}
