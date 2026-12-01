import type { Mode } from "@nell/ui";
import { colors } from "@nell/ui";
import { ModeProvider } from "@nell/ui/native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** A scrolling, keyboard-aware page in the given mode, with an optional fixed footer (e.g. the caree's bottom bar). */
export function Screen({
  mode,
  children,
  footer,
}: {
  mode: Mode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <ModeProvider mode={mode}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.ground }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 24, gap: 20, flexGrow: 1 }}
          >
            {children}
          </ScrollView>
          {footer}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ModeProvider>
  );
}
