import type { ReactNode } from "react";
import { Text as RNText, type TextStyle } from "react-native";
import { colors, fonts, nativeFonts } from "../tokens.js";
import { useSizes } from "./mode.js";

type TextColor = "ink" | "muted" | "primary" | "alertText" | "info" | "onPrimary";

interface TextProps {
  children: ReactNode;
  color?: TextColor;
  style?: TextStyle;
  numberOfLines?: number;
}

/** Screen and section headings (Bricolage Grotesque). `title` is the screen's main heading. */
export function Heading({
  children,
  level = "heading",
  color = "ink",
  style,
}: TextProps & { level?: "title" | "heading" }) {
  const s = useSizes();
  const fontSize = level === "title" ? s.title : s.heading;
  return (
    <RNText
      accessibilityRole="header"
      style={[
        {
          fontFamily: nativeFonts.heading,
          fontSize,
          lineHeight: Math.round(fontSize * 1.2),
          letterSpacing: fontSize * fonts.headingLetterSpacing,
          color: colors[color],
        },
        style,
      ]}
    >
      {children}
    </RNText>
  );
}

/** Body text (Lexend). `size="small"` is still ≥ 22px in caree mode. */
export function Body({
  children,
  color = "ink",
  weight = "regular",
  size = "body",
  style,
  numberOfLines,
}: TextProps & { weight?: "regular" | "semibold" | "bold"; size?: "body" | "small" }) {
  const s = useSizes();
  const fontSize = size === "small" ? s.small : s.body;
  const fontFamily =
    weight === "bold"
      ? nativeFonts.bodyBold
      : weight === "semibold"
        ? nativeFonts.bodySemiBold
        : nativeFonts.body;
  return (
    <RNText
      numberOfLines={numberOfLines}
      style={[
        {
          fontFamily,
          fontSize,
          lineHeight: Math.round(fontSize * s.lineHeight),
          color: colors[color],
        },
        style,
      ]}
    >
      {children}
    </RNText>
  );
}
