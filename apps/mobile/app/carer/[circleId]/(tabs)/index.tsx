// Carer "Today" (HANDOFF §3): status card (checked in / not yet / missed), things to know (raised
// items), and setting up her phone. Updates live. "I'll call her now" (claiming) arrives with N-010.
import {
  formatCheckinBy,
  getCheckinStatus,
  getRaisedItems,
  watchCircleToday,
  type CheckinStatus,
  type RaisedItem,
} from "@nell/api";
import { carer } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button, Card, Heading } from "@nell/ui/native";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Screen } from "../../../../src/components/Screen";
import { useCircleId, useMyCircle } from "../../../../src/lib/circle";
import { supabase } from "../../../../src/lib/supabase";

function clock(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: timezone,
  })
    .format(new Date(iso))
    .replace(/\s/g, "");
}

function StatusCard({ label, status }: { label: string; status: CheckinStatus }) {
  const by = formatCheckinBy(status.checkinBy);
  if (status.state === "checked_in" && status.mood && status.checkedInAt) {
    return (
      <Card tone={status.mood === "low" ? "info" : "primary"}>
        <Body weight="semibold">
          {carer.status.checkedIn(label, clock(status.checkedInAt, status.timezone), status.mood)}
        </Body>
      </Card>
    );
  }
  if (status.state === "missed") {
    return (
      <Card tone="alert">
        <Body weight="semibold" color="alertText">
          {carer.status.notYet(label)}
        </Body>
        <Body color="muted">{carer.status.missedDetail(by)}</Body>
      </Card>
    );
  }
  return (
    <Card>
      <Body>{carer.status.waiting(label, by)}</Body>
    </Card>
  );
}

export default function CarerToday() {
  const circleId = useCircleId();
  const circle = useMyCircle(circleId);
  const [status, setStatus] = useState<CheckinStatus | null>();
  const [raised, setRaised] = useState<RaisedItem[]>([]);

  const load = useCallback(() => {
    getCheckinStatus(supabase, circleId)
      .then(setStatus)
      .catch(() => setStatus((s) => s ?? null));
    getRaisedItems(supabase, circleId)
      .then(setRaised)
      .catch(() => undefined);
  }, [circleId]);

  useFocusEffect(load);
  useEffect(() => watchCircleToday(supabase, circleId, load), [circleId, load]);

  async function signOut() {
    // This phone only. The default ("global") would also sign the carer out on their laptop and other devices.
    await supabase.auth.signOut({ scope: "local" });
    router.replace("/");
  }

  const label = circle?.careeLabel ?? "";

  return (
    <Screen mode="carer">
      <Body size="small" color="muted">
        {carer.tabs.today}
      </Body>
      <Heading level="title">{label || " "}</Heading>

      {status === undefined ? (
        <View style={{ padding: 16, alignItems: "center" }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : status && label ? (
        <StatusCard label={label} status={status} />
      ) : null}

      {raised.length > 0 ? (
        <>
          <Heading>{carer.raised.heading}</Heading>
          {raised.map((r) => (
            <Card key={r.id} tone="info">
              <Body weight="semibold">{r.title}</Body>
              <Body size="small" color="muted">
                {carer.raised.sharedBy(label)}
              </Body>
            </Card>
          ))}
        </>
      ) : null}

      {label ? (
        <Button
          label={carer.today.sendToPhone(label)}
          variant="secondary"
          onPress={() => router.push(`/carer/${circleId}/pair`)}
          block
        />
      ) : null}
      <Button label={carer.today.signOut} variant="quiet" onPress={signOut} />
    </Screen>
  );
}
