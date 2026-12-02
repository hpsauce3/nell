// "Who did what" (N-013): the family owner's view of the circle's audit trail, newest first,
// grouped by day. The database only returns rows to the owner; the Today button is owner-only too.
import {
  ACTIVITY_PAGE,
  getCheckinStatus,
  getCircleActivity,
  groupByDay,
  type ActivityItem,
} from "@nell/api";
import { carer } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button, Card, Heading } from "@nell/ui/native";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Screen } from "../../../src/components/Screen";
import { useCircleId, useMyCircle } from "../../../src/lib/circle";
import { supabase } from "../../../src/lib/supabase";

function dayHeading(day: string, timeZone: string): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone }).format(
    new Date(Date.now() - 86_400_000),
  );
  if (day === today) return carer.activity.today;
  if (day === yesterday) return carer.activity.yesterday;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));
}

function timeOf(at: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  })
    .format(new Date(at))
    .replace(/\s/g, "");
}

export default function Activity() {
  const circleId = useCircleId();
  const circle = useMyCircle(circleId);
  const [items, setItems] = useState<ActivityItem[]>();
  const [timeZone, setTimeZone] = useState("Europe/London");
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getCheckinStatus(supabase, circleId)
      .then((s) => s && setTimeZone(s.timezone))
      .catch(() => undefined);
    getCircleActivity(supabase, circleId)
      .then((page) => {
        setItems(page);
        setMore(page.length === ACTIVITY_PAGE);
      })
      .catch(() => {
        setItems((i) => i ?? []);
        setFailed(true);
      });
  }, [circleId]);

  useFocusEffect(load);

  async function older() {
    const last = items?.[items.length - 1];
    if (!last) return;
    setLoadingOlder(true);
    try {
      const page = await getCircleActivity(supabase, circleId, last.at);
      setItems((i) => [...(i ?? []), ...page]);
      setMore(page.length === ACTIVITY_PAGE);
    } catch {
      setFailed(true);
    } finally {
      setLoadingOlder(false);
    }
  }

  const label = circle?.careeLabel ?? "";
  const who = (i: ActivityItem) =>
    i.byMe ? carer.activity.you : (i.actorLabel ?? carer.activity.nell);

  return (
    <Screen mode="carer">
      <Heading level="title">{carer.activity.title}</Heading>
      {label ? <Body color="muted">{carer.activity.intro(label)}</Body> : null}

      {failed ? (
        <Card tone="alert">
          <Body color="alertText">{carer.activity.failed}</Body>
          <Button label={carer.activity.retry} variant="secondary" onPress={load} />
        </Card>
      ) : null}

      {items === undefined ? (
        <View style={{ padding: 24, alignItems: "center" }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : items.length === 0 && !failed ? (
        <Card>
          <Body>{carer.activity.empty}</Body>
        </Card>
      ) : (
        groupByDay(items, timeZone).map((g) => (
          <View key={g.day} style={{ gap: 12 }}>
            <Heading>{dayHeading(g.day, timeZone)}</Heading>
            <Card>
              {g.items.map((i) => (
                <View key={i.id} style={{ flexDirection: "row", gap: 12 }}>
                  <Body size="small" color="muted" style={{ width: 72 }}>
                    {timeOf(i.at, timeZone)}
                  </Body>
                  <Body size="small" style={{ flex: 1 }}>
                    {carer.activity.line({
                      action: i.action,
                      who: who(i),
                      careeLabel: label,
                      byCaree: i.byCaree,
                      byMe: i.byMe,
                      task: i.objectLabel,
                    })}
                  </Body>
                </View>
              ))}
            </Card>
          </View>
        ))
      )}

      {more ? (
        <Button
          label={carer.activity.older}
          variant="secondary"
          onPress={older}
          disabled={loadingOlder}
          block
        />
      ) : null}
    </Screen>
  );
}
