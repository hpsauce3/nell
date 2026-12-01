// Design tokens from HANDOFF §9. Platform-agnostic values; RN and web adapters come in N-004.

export const colors = {
  ground: "#FBF7F0",
  ink: "#1F2A2E",
  muted: "#4A5558",
  primary: "#0E6B5C",
  primaryHover: "#09493F",
  primaryTint: "#E3F1EE",
  warmSurface: "#EFE7DA",
  border: "#E6DDCF",
  borderStrong: "#D8CDBC",
  alert: "#B4430E",
  alertText: "#9A3A0C",
  alertTint: "#FFF4EC",
  info: "#2F5D8A",
  infoTint: "#EAF0F7",
  agency: "#6B4E8A",
} as const;

export const fonts = {
  body: "Lexend",
  heading: "Bricolage Grotesque",
  headingLetterSpacing: "-0.01em",
} as const;

export const radius = { card: 20, button: 18, pill: 999 } as const;

export type Mode = "caree" | "carer";

/** Size scale per mode. Caree: body ≥ 22px, targets ≥ 64px. Carer: targets ≥ 44px. */
export const sizes: Record<
  Mode,
  { body: number; heading: number; button: number; minTarget: number }
> = {
  caree: { body: 22, heading: 30, button: 24, minTarget: 64 },
  carer: { body: 16, heading: 24, button: 16, minTarget: 44 },
};
