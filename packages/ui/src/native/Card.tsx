import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { colors, radius, tones, type Tone } from "../tokens.js";
import { useSizes } from "./mode.js";

export interface CardProps {
  children: ReactNode;
  /** `neutral` is a white card; the others are tinted (e.g. `alert` for a missed check-in). */
  tone?: Tone;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function Card({ children, tone = "neutral", style, accessibilityLabel }: CardProps) {
  const s = useSizes();
  const tinted = tone !== "neutral";
  return (
    <View
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          backgroundColor: tinted ? tones[tone].bg : colors.surface,
          borderColor: tinted ? tones[tone].bg : colors.border,
          borderWidth: 1,
          borderRadius: radius.card,
          padding: s.pad,
          gap: s.pad / 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
