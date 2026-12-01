import { Pressable, View, type ViewStyle } from "react-native";
import { colors, nativeFonts, radius } from "../tokens.js";
import { useSizes } from "./mode.js";
import { Body } from "./Text.js";

export type ButtonVariant = "primary" | "secondary" | "alert" | "quiet";

const palette: Record<ButtonVariant, { bg: string; pressed: string; fg: string; border: string }> =
  {
    primary: {
      bg: colors.primary,
      pressed: colors.primaryHover,
      fg: colors.onPrimary,
      border: colors.primary,
    },
    secondary: {
      bg: colors.surface,
      pressed: colors.primaryTint,
      fg: colors.primary,
      border: colors.borderStrong,
    },
    alert: {
      bg: colors.alert,
      pressed: colors.alertHover,
      fg: colors.onPrimary,
      border: colors.alert,
    },
    quiet: {
      bg: "transparent",
      pressed: colors.warmSurface,
      fg: colors.primary,
      border: "transparent",
    },
  };

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Stretch to the container's width (e.g. the caree's bottom bar). */
  block?: boolean;
  accessibilityHint?: string;
  style?: ViewStyle;
}

/** One button for both modes. Height never drops below the mode's minimum touch target. */
export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  block,
  accessibilityHint,
  style,
}: ButtonProps) {
  const s = useSizes();
  const p = palette[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: s.minTarget,
          minWidth: s.minTarget,
          paddingHorizontal: s.pad,
          borderRadius: radius.button,
          borderWidth: 2,
          borderColor: p.border,
          backgroundColor: pressed ? p.pressed : p.bg,
          alignItems: "center",
          justifyContent: "center",
          alignSelf: block ? "stretch" : "flex-start",
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      <View>
        <Body
          weight="semibold"
          style={{
            fontFamily: nativeFonts.bodySemiBold,
            fontSize: s.button,
            color: p.fg,
            textAlign: "center",
          }}
        >
          {label}
        </Body>
      </View>
    </Pressable>
  );
}
