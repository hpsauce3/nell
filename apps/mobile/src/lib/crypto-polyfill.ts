// Supabase's PKCE sign-in needs WebCrypto: getRandomValues for the secret verifier and
// subtle.digest for its SHA-256 challenge. React Native has neither, so supabase-js would fall
// back to Math.random and a "plain" challenge. Fill them from expo-crypto (native, secure).
import * as Crypto from "expo-crypto";

type MinimalCrypto = {
  getRandomValues?: typeof Crypto.getRandomValues;
  subtle?: { digest: (algorithm: string, data: BufferSource) => Promise<ArrayBuffer> };
};

const g = globalThis as unknown as { crypto?: MinimalCrypto };
g.crypto ??= {};

if (typeof g.crypto.getRandomValues !== "function") {
  g.crypto.getRandomValues = Crypto.getRandomValues;
}
if (!g.crypto.subtle) {
  g.crypto.subtle = {
    digest: (algorithm, data) => Crypto.digest(algorithm as Crypto.CryptoDigestAlgorithm, data),
  };
}
