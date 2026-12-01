// The magic link opens the app here with ?code=… (or an error). Exchange it, then start over at /.
import { exchangeCodeFromUrl } from "@nell/api";
import { carer } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button } from "@nell/ui/native";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator } from "react-native";
import { Screen } from "../../src/components/Screen";
import { supabase } from "../../src/lib/supabase";

export default function AuthCallback() {
  const params = useLocalSearchParams<Record<string, string>>();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const query = new URLSearchParams(params).toString();
    exchangeCodeFromUrl(supabase, `nell://auth/callback?${query}`)
      .then(() => router.replace("/"))
      .catch(() => setFailed(true));
  }, [params]);

  return (
    <Screen mode="carer">
      {failed ? (
        <>
          <Body>{carer.callback.failed}</Body>
          <Button label={carer.callback.tryAgain} onPress={() => router.replace("/sign-in")} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.primary} size="large" />
          <Body color="muted">{carer.callback.signingIn}</Body>
        </>
      )}
    </Screen>
  );
}
