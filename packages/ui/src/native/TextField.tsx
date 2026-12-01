import { useState } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { colors, nativeFonts, radius } from "../tokens.js";
import { useSizes } from "./mode.js";
import { Body } from "./Text.js";

export interface TextFieldProps extends Omit<TextInputProps, "style" | "placeholderTextColor"> {
  label: string;
  hint?: string;
  error?: string;
}

/** Labelled text input sized for the current mode. Carer mode only: carees never type. */
export function TextField({ label, hint, error, ...input }: TextFieldProps) {
  const s = useSizes();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Body weight="semibold">{label}</Body>
      {hint ? (
        <Body size="small" color="muted">
          {hint}
        </Body>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={colors.muted}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        {...input}
        style={{
          minHeight: s.minTarget,
          paddingHorizontal: s.pad * 0.75,
          borderRadius: radius.button,
          borderWidth: 2,
          borderColor: error ? colors.alert : focused ? colors.primary : colors.borderStrong,
          backgroundColor: colors.surface,
          fontFamily: nativeFonts.body,
          fontSize: s.body,
          color: colors.ink,
        }}
      />
      {error ? (
        <Body size="small" color="alertText">
          {error}
        </Body>
      ) : null}
    </View>
  );
}
