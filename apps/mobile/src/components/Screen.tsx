import type { Mode } from "@nell/ui";
import { colors } from "@nell/ui";
import { ModeProvider } from "@nell/ui/native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** A scrolling, keyboard-aware page in the given mode. */
export function Screen({ mode, children }: { mode: Mode; children: ReactNode }) {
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
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ModeProvider>
  );
}
