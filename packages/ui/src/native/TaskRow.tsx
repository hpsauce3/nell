import { View } from "react-native";
import { colors, type Tone } from "../tokens.js";
import { Button } from "./Button.js";
import { Card } from "./Card.js";
import { useMode } from "./mode.js";
import { Pill } from "./Pill.js";
import { Body } from "./Text.js";

export interface TaskRowProps {
  title: string;
  /** Already formatted, e.g. "9:00am". */
  time?: string;
  /** From @nell/copy, e.g. "Sarah added this". */
  sourceLabel: string;
  sourceTone?: Tone;
  done?: boolean;
  /** Show the Done button (task.ask_to_tick and not done yet). */
  canTick?: boolean;
  onDone?: () => void;
  /** Button text, from @nell/copy. */
  doneLabel: string;
  /** Shown instead of the button once ticked, from @nell/copy. */
  doneStatusLabel: string;
}

/**
 * One item on the caree's day (caree mode) or "Her day" (carer mode).
 * Caree mode stacks the Done button full-width under the text so it's easy to hit;
 * carer mode puts it on the right.
 */
export function TaskRow({
  title,
  time,
  sourceLabel,
  sourceTone = "neutral",
  done,
  canTick,
  onDone,
  doneLabel,
  doneStatusLabel,
}: TaskRowProps) {
  const caree = useMode() === "caree";
  const summary = [time, title, sourceLabel, done ? doneStatusLabel : undefined]
    .filter(Boolean)
    .join(", ");

  const text = (
    <View style={{ flex: caree ? undefined : 1, gap: 6 }} accessible accessibilityLabel={summary}>
      {time ? (
        <Body size="small" color="muted">
          {time}
        </Body>
      ) : null}
      <Body weight="semibold" color={done ? "muted" : "ink"}>
        {title}
      </Body>
      <Pill label={sourceLabel} tone={sourceTone} />
    </View>
  );

  const action = done ? (
    <Pill label={`✓ ${doneStatusLabel}`} tone="primary" />
  ) : canTick ? (
    <Button label={doneLabel} onPress={onDone} block={caree} accessibilityHint={title} />
  ) : null;

  return (
    <Card style={done ? { backgroundColor: colors.ground } : undefined}>
      {caree ? (
        <>
          {text}
          {action}
        </>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {text}
          {action}
        </View>
      )}
    </Card>
  );
}
