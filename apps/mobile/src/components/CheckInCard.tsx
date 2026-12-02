// The caree's morning check-in (HANDOFF §3): three big answers. "Not so good" asks before telling
// anyone (consent default 'ask first'), then offers the 111/999 line. Once answered it shrinks to
// "You've said hello. Sarah can see."
import type { CheckIn } from "@nell/api";
import { caree, carer, safety } from "@nell/copy";
import { Body, Button, Card, Pill } from "@nell/ui/native";
import { useState } from "react";

type Step = "question" | "ask" | "afterLow";

export function CheckInCard({
  answered,
  waiting,
  carerLabel,
  careeName,
  onSubmit,
}: {
  answered: boolean;
  waiting: boolean;
  carerLabel: string;
  careeName: string;
  onSubmit: (checkIn: CheckIn) => void;
}) {
  const [step, setStep] = useState<Step>("question");
  const [shared, setShared] = useState(false);
  const who = carerLabel || "your family";

  if (step === "afterLow") {
    return (
      <Card tone="info">
        <Body>{shared ? caree.checkIn.lowShared(who) : caree.checkIn.lowKept}</Body>
        <Body color="muted">{safety.seekHelp}</Body>
        {waiting ? <Pill label={caree.checkIn.savedOffline} tone="info" /> : null}
      </Card>
    );
  }

  if (answered) {
    return (
      <Pill
        label={waiting ? caree.checkIn.savedOffline : caree.checkIn.saidHello(who)}
        tone={waiting ? "info" : "primary"}
      />
    );
  }

  if (step === "ask") {
    const answer = (yes: boolean) => {
      setShared(yes);
      setStep("afterLow");
      onSubmit({ mood: "low", shareLow: yes, lowTitle: carer.raised.lowMood(careeName) });
    };
    return (
      <Card>
        <Body weight="semibold">{caree.checkIn.shareAsk(who)}</Body>
        <Button label={caree.checkIn.shareYes(who)} block onPress={() => answer(true)} />
        <Button
          label={caree.checkIn.shareNo}
          variant="secondary"
          block
          onPress={() => answer(false)}
        />
      </Card>
    );
  }

  return (
    <Card>
      <Body weight="semibold">{caree.checkIn.question}</Body>
      <Button
        label={caree.checkIn.good}
        variant="secondary"
        block
        onPress={() => onSubmit({ mood: "good" })}
      />
      <Button
        label={caree.checkIn.okay}
        variant="secondary"
        block
        onPress={() => onSubmit({ mood: "okay" })}
      />
      <Button label={caree.checkIn.low} variant="secondary" block onPress={() => setStep("ask")} />
    </Card>
  );
}
