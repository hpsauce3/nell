import { isEmailRateLimited, normaliseEmailCode, sendMagicLink, verifyEmailCode } from "@nell/api";
import { carer } from "@nell/copy";
import { Body, Button, Heading, TextField } from "@nell/ui/native";
import * as Linking from "expo-linking";
import { Link, router } from "expo-router";
import { useState } from "react";
import { Screen } from "../src/components/Screen";
import { supabase } from "../src/lib/supabase";

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string>();
  // true when the carer chose "I already have a code" (nothing was just sent)
  const [codeOnly, setCodeOnly] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [checking, setChecking] = useState(false);

  async function signInWithCode() {
    if (!sentTo) return;
    if (!normaliseEmailCode(code)) {
      setCodeError(carer.signIn.codeMalformed);
      return;
    }
    setCodeError(undefined);
    setChecking(true);
    try {
      await verifyEmailCode(supabase, sentTo, code);
      router.replace("/");
    } catch {
      setCodeError(carer.signIn.codeInvalid);
      setChecking(false);
    }
  }

  async function send() {
    if (!looksLikeEmail(email)) {
      setError(carer.signIn.invalidEmail);
      return;
    }
    setError(undefined);
    setSending(true);
    try {
      // nell://auth/callback in a build; exp://<host>/--/auth/callback in Expo Go.
      await sendMagicLink(supabase, email, Linking.createURL("auth/callback"));
      setCodeOnly(false);
      setSentTo(email.trim());
    } catch (e) {
      setError(isEmailRateLimited(e) ? carer.signIn.rateLimited : carer.signIn.failed);
    } finally {
      setSending(false);
    }
  }

  if (sentTo) {
    return (
      <Screen mode="carer">
        <Heading level="title">
          {codeOnly ? carer.signIn.codeTitle : carer.signIn.sentTitle}
        </Heading>
        <Body>{codeOnly ? carer.signIn.codeIntro(sentTo) : carer.signIn.sent(sentTo)}</Body>
        <TextField
          label={codeOnly ? carer.signIn.codeFieldLabel : carer.signIn.codeLabel}
          hint={codeOnly ? undefined : carer.signIn.codeHint}
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={12}
          returnKeyType="done"
          onSubmitEditing={signInWithCode}
          error={codeError}
        />
        <Button
          label={checking ? carer.signIn.codeChecking : carer.signIn.codeSubmit}
          onPress={signInWithCode}
          disabled={checking}
          block
        />
        <Button
          label={carer.signIn.useDifferentEmail}
          variant="quiet"
          onPress={() => {
            setSentTo(undefined);
            setCode("");
            setCodeError(undefined);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen mode="carer">
      <Heading level="title">{carer.signIn.title}</Heading>
      <Body color="muted">{carer.signIn.intro}</Body>
      <TextField
        label={carer.signIn.emailLabel}
        placeholder={carer.signIn.emailPlaceholder}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={send}
        error={error}
      />
      <Button
        label={sending ? carer.signIn.sending : carer.signIn.send}
        onPress={send}
        disabled={sending}
        block
      />
      <Button
        label={carer.signIn.haveCode}
        variant="quiet"
        onPress={() => {
          // Go straight to the code field for an email we sent earlier; nothing is sent.
          if (!looksLikeEmail(email)) {
            setError(carer.signIn.invalidEmail);
            return;
          }
          setError(undefined);
          setCodeOnly(true);
          setSentTo(email.trim());
        }}
      />
      <Button
        label={carer.enterCode.link}
        variant="quiet"
        onPress={() => router.push("/pair-code")}
      />
      {__DEV__ ? (
        <Link href="/dev/ui" style={{ padding: 12 }}>
          UI preview (dev only)
        </Link>
      ) : null}
    </Screen>
  );
}
