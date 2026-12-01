// "Who are you looking after?" → create_circle_for_caree → that circle's Today.
import { createCircleForCaree } from "@nell/api";
import { carer } from "@nell/copy";
import { Body, Button, Heading, TextField } from "@nell/ui/native";
import { router } from "expo-router";
import { useState } from "react";
import { Screen } from "../src/components/Screen";
import { supabase } from "../src/lib/supabase";

export default function Setup() {
  const [carerName, setCarerName] = useState("");
  const [careeName, setCareeName] = useState("");
  const [careeLabel, setCareeLabel] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!carerName.trim() || !careeName.trim()) {
      setError(carer.setup.missing);
      return;
    }
    setError(undefined);
    setSaving(true);
    try {
      const circleId = await createCircleForCaree(supabase, { carerName, careeName, careeLabel });
      router.replace(`/carer/${circleId}`);
    } catch {
      setError(carer.setup.failed);
      setSaving(false);
    }
  }

  return (
    <Screen mode="carer">
      <Heading level="title">{carer.setup.title}</Heading>
      <TextField
        label={carer.setup.yourName}
        hint={carer.setup.yourNameHint}
        value={carerName}
        onChangeText={setCarerName}
        autoComplete="given-name"
        textContentType="givenName"
        autoCapitalize="words"
      />
      <TextField
        label={carer.setup.theirName}
        hint={carer.setup.theirNameHint}
        value={careeName}
        onChangeText={setCareeName}
        autoCapitalize="words"
      />
      <TextField
        label={carer.setup.theirLabel}
        hint={carer.setup.theirLabelHint}
        value={careeLabel}
        onChangeText={setCareeLabel}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={save}
      />
      {error ? <Body color="alertText">{error}</Body> : null}
      <Button
        label={saving ? carer.setup.saving : carer.setup.save}
        onPress={save}
        disabled={saving}
        block
      />
    </Screen>
  );
}
