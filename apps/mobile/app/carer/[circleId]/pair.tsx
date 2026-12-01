// "Send Nell to Mum's phone": a one-time code shown as a QR code, a shareable link, and typed text.
import { formatPairingCode, getMyCircles, issuePairingLink, type PairingLink } from "@nell/api";
import { carer } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button, Card, Heading } from "@nell/ui/native";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Share, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Screen } from "../../../src/components/Screen";
import { supabase } from "../../../src/lib/supabase";

export default function PairPhone() {
  const { circleId } = useLocalSearchParams<{ circleId: string }>();
  const [label, setLabel] = useState("");
  const [link, setLink] = useState<PairingLink>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([getMyCircles(supabase), issuePairingLink(supabase, circleId)])
      .then(([circles, issued]) => {
        if (!live) return;
        setLabel(circles.find((c) => c.circleId === circleId)?.careeLabel ?? "");
        setLink(issued);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [circleId, attempt]);

  const newCode = useCallback(() => {
    setLink(undefined);
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  // nell://pair?code=… in a build; exp://<host>/--/pair?code=… in Expo Go.
  const url = link ? Linking.createURL("pair", { queryParams: { code: link.code } }) : "";
  const shown = link ? formatPairingCode(link.code) : "";

  return (
    <Screen mode="carer">
      {label ? (
        <>
          <Heading level="title">{carer.pair.title(label)}</Heading>
          <Body>{carer.pair.step1(label)}</Body>
          <Body>{carer.pair.step2}</Body>
        </>
      ) : null}

      {failed ? (
        <Card tone="alert">
          <Body color="alertText">{carer.pair.failed}</Body>
          <Button label={carer.pair.newCode} onPress={newCode} />
        </Card>
      ) : !link ? (
        <View style={{ alignItems: "center", gap: 12, padding: 24 }}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Body color="muted">{carer.pair.making}</Body>
        </View>
      ) : (
        <>
          <Card style={{ alignItems: "center" }}>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={carer.pair.qrLabel(label)}
            >
              <QRCode value={url} size={220} color={colors.ink} backgroundColor={colors.surface} />
            </View>
          </Card>
          <Button
            label={carer.pair.share}
            block
            onPress={() => Share.share({ message: carer.pair.shareMessage(label, url, shown) })}
          />
          <Body color="muted">{carer.pair.orType}</Body>
          {/* Read the code out one character at a time. */}
          <View accessible accessibilityLabel={shown.split("").join(" ")}>
            <Heading>{shown}</Heading>
          </View>
          <Body size="small" color="muted">
            {carer.pair.expiry}
          </Body>
          <Button label={carer.pair.newCode} variant="secondary" onPress={newCode} />
          <Button label={carer.pair.done} variant="quiet" onPress={() => router.back()} />
        </>
      )}
    </Screen>
  );
}
