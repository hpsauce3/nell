// The pairing link opens here on the caree's phone: nell://pair?code=… (or exp://…/--/pair?code=… in Expo Go).
// Signs the phone in anonymously, redeems the code, and goes straight to her day. No password, no typing.
import { isCareeDevice, redeemPairingCode } from "@nell/api";
import { caree } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button } from "@nell/ui/native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Screen } from "../src/components/Screen";
import { useSession } from "../src/lib/session";
import { supabase } from "../src/lib/supabase";

export default function Pair() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const session = useSession();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    // Wait for the stored session to load; a phone that's already paired skips straight to its day.
    if (session === undefined || isCareeDevice(session) || started.current) return;
    started.current = true;
    redeemPairingCode(supabase, code ?? "")
      .then(() => router.replace("/caree"))
      .catch(() => setFailed(true));
  }, [session, code]);

  if (isCareeDevice(session)) return <Redirect href="/caree" />;

  return (
    <Screen mode="caree">
      {failed ? (
        <>
          <Body>{caree.pairing.failed}</Body>
          <Button label={caree.pairing.tryAgain} onPress={() => router.replace("/sign-in")} block />
        </>
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 24 }}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Body>{caree.pairing.settingUp}</Body>
        </View>
      )}
    </Screen>
  );
}
