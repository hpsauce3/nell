// For whoever is setting up the caree's phone when scanning or opening the link isn't possible:
// type the 8-character code, then carry on exactly as the link would.
import { normalisePairingCode } from "@nell/api";
import { carer } from "@nell/copy";
import { Body, Button, Heading, TextField } from "@nell/ui/native";
import { router } from "expo-router";
import { useState } from "react";
import { Screen } from "../src/components/Screen";

export default function PairCode() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();

  function submit() {
    const tidy = normalisePairingCode(code);
    if (!tidy) {
      setError(carer.enterCode.malformed);
      return;
    }
    router.replace({ pathname: "/pair", params: { code: tidy } });
  }

  return (
    <Screen mode="carer">
      <Heading level="title">{carer.enterCode.title}</Heading>
      <Body>{carer.enterCode.intro}</Body>
      <TextField
        label={carer.enterCode.label}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        returnKeyType="go"
        onSubmitEditing={submit}
        error={error}
      />
      <Button label={carer.enterCode.submit} onPress={submit} block />
    </Screen>
  );
}
