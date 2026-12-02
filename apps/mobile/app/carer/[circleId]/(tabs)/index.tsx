// Carer "Today" (HANDOFF §3): status card (checked in / not yet / missed, with the missed-check-in
// escalation: "I'll call Granny now" → "You're calling Granny" / "Tom is calling Granny" → "Granny is
// fine"), things to know (raised items), and setting up her phone. Updates live.
import {
  claimEscalation,
  formatCheckinBy,
  getCheckinStatus,
  getRaisedItems,
  resolveEscalation,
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

function StatusCard({
  label,
  status,
  onChanged,
}: {
  label: string;
  status: CheckinStatus;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const by = formatCheckinBy(status.checkinBy);
  const esc = status.escalation;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch {
      setError(carer.escalation.claimFailed);
    } finally {
      setBusy(false);
      onChanged();
    }
  }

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
    // Sorted by hand (she hasn't checked in, but someone has dealt with it).
    if (esc?.state === "resolved") {
      return (
        <Card>
          <Body weight="semibold">{carer.status.notYet(label)}</Body>
          <Body color="muted">{carer.escalation.sorted(carer.escalation.isFine(label))}</Body>
        </Card>
      );
    }
    if (esc?.state === "claimed") {
      return (
        <Card tone="alert">
          <Body weight="semibold" color="alertText">
            {esc.claimedByMe
              ? carer.escalation.youAreCalling(label)
              : carer.escalation.someoneCalling(esc.claimedBy ?? "", label)}
          </Body>
          {esc.claimedByMe ? (
            <>
              <Button
                label={carer.escalation.isFine(label)}
                disabled={busy}
                onPress={() =>
                  run(() => resolveEscalation(supabase, esc.id, carer.escalation.isFine(label)))
                }
              />
              <Body size="small" color="muted">
                {carer.escalation.ifWorried(label)}
              </Body>
            </>
          ) : null}
        </Card>
      );
    }
    return (
      <Card tone="alert">
        <Body weight="semibold" color="alertText">
          {carer.status.notYet(label)}
        </Body>
        <Body color="muted">
          {esc?.state === "circle_alerted"
            ? carer.escalation.alerted
            : esc && esc.state !== "waiting"
              ? carer.escalation.nudged(label)
              : carer.status.missedDetail(by)}
        </Body>
        {esc ? (
          <Button
            label={carer.escalation.claim(label)}
            variant="alert"
            disabled={busy}
            onPress={() => run(() => claimEscalation(supabase, esc.id))}
          />
        ) : null}
        {error ? (
          <Body size="small" color="alertText">
            {error}
          </Body>
        ) : null}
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
        <StatusCard label={label} status={status} onChanged={load} />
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
      {circle?.role === "family_owner" ? (
        <Button
          label={carer.activity.open}
          variant="secondary"
          onPress={() => router.push(`/carer/${circleId}/activity`)}
          block
        />
      ) : null}
      <Button label={carer.today.signOut} variant="quiet" onPress={signOut} />
    </Screen>
  );
}
