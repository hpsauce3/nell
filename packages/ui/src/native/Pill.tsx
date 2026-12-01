import { View } from "react-native";
import { radius, tones, type Tone } from "../tokens.js";
import { useSizes } from "./mode.js";
import { Body } from "./Text.js";

/** Small rounded label: task source ("Sarah added this"), status ("You've said hello"). */
export function Pill({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const s = useSizes();
  const t = tones[tone];
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: t.bg,
        borderRadius: radius.pill,
        paddingHorizontal: s.pad * 0.6,
        paddingVertical: s.pad * 0.2,
      }}
    >
      <Body size="small" weight="semibold" style={{ color: t.fg }}>
        {label}
      </Body>
    </View>
  );
}
