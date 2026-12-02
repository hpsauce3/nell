// Carer "Today" for one circle. Empty until the caree's phone is paired (N-006) and checks in (N-009).
import { getMyCircles } from "@nell/api";
import { carer } from "@nell/copy";
import { Body, Button, Card, Heading } from "@nell/ui/native";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Screen } from "../../../../src/components/Screen";
import { useCircleId } from "../../../../src/lib/circle";
import { supabase } from "../../../../src/lib/supabase";

export default function CarerToday() {
  const circleId = useCircleId();
  const [label, setLabel] = useState<string>();

  useEffect(() => {
    getMyCircles(supabase)
      .then((circles) => setLabel(circles.find((c) => c.circleId === circleId)?.careeLabel))
      .catch(() => setLabel(undefined));
  }, [circleId]);

  async function signOut() {
    // This phone only. The default ("global") would also sign the carer out on their laptop and other devices.
    await supabase.auth.signOut({ scope: "local" });
    router.replace("/");
  }

  return (
    <Screen mode="carer">
      <Body size="small" color="muted">
        {carer.tabs.today}
      </Body>
      <Heading level="title">{label ?? " "}</Heading>
      {label ? (
        <Card>
          <Body weight="semibold">{carer.today.empty(label)}</Body>
          <Body color="muted">{carer.today.nextStep(label)}</Body>
          <Button
            label={carer.today.sendToPhone(label)}
            onPress={() => router.push(`/carer/${circleId}/pair`)}
            block
          />
        </Card>
      ) : null}
      <Button label={carer.today.signOut} variant="quiet" onPress={signOut} />
    </Screen>
  );
}
