// Design tokens from docs/HANDOFF.md §9. Platform-agnostic: native components and the web CSS
// variables (`@nell/ui/tokens.css`) are both generated from these values.

export const colors = {
  ground: "#FBF7F0",
  surface: "#FFFFFF",
  ink: "#1F2A2E",
  muted: "#4A5558",
  primary: "#0E6B5C",
  primaryHover: "#09493F",
  primaryTint: "#E3F1EE",
  onPrimary: "#FFFFFF",
  warmSurface: "#EFE7DA",
  border: "#E6DDCF",
  borderStrong: "#D8CDBC",
  alert: "#B4430E",
  alertHover: "#9A3A0C",
  alertText: "#9A3A0C",
  alertTint: "#FFF4EC",
  info: "#2F5D8A",
  infoTint: "#EAF0F7",
  agency: "#6B4E8A",
  agencyTint: "#F1ECF6",
} as const;
export type ColorName = keyof typeof colors;

export const fonts = {
  body: "Lexend",
  heading: "Bricolage Grotesque",
  headingLetterSpacing: -0.01, // em
} as const;

/** Font family names as registered by @expo-google-fonts in apps/mobile/app/_layout.tsx. */
export const nativeFonts = {
  body: "Lexend_400Regular",
  bodySemiBold: "Lexend_600SemiBold",
  bodyBold: "Lexend_700Bold",
  headingSemiBold: "BricolageGrotesque_600SemiBold",
  heading: "BricolageGrotesque_700Bold",
} as const;

export const radius = { card: 20, button: 18, pill: 999 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export type Mode = "caree" | "carer";

export interface SizeScale {
  /** Body text, px. Caree ≥ 22 (CLAUDE.md non-negotiable 5). */
  body: number;
  /** Secondary text (times, labels). Caree mode keeps this at body size: no small text for carees. */
  small: number;
  heading: number;
  title: number;
  button: number;
  /** Minimum touch target, px. Caree ≥ 64, carer ≥ 44. */
  minTarget: number;
  /** Card padding, px. */
  pad: number;
  lineHeight: number;
}

export const sizes: Record<Mode, SizeScale> = {
  caree: {
    body: 22,
    small: 22,
    heading: 30,
    title: 34,
    button: 24,
    minTarget: 64,
    pad: 20,
    lineHeight: 1.35,
  },
  carer: {
    body: 16,
    small: 14,
    heading: 22,
    title: 28,
    button: 16,
    minTarget: 44,
    pad: 16,
    lineHeight: 1.45,
  },
};

export type Tone = "neutral" | "primary" | "info" | "alert" | "agency";

/** Foreground/background pairs for pills and tinted cards. */
export const tones: Record<Tone, { fg: string; bg: string }> = {
  neutral: { fg: colors.muted, bg: colors.warmSurface },
  primary: { fg: colors.primaryHover, bg: colors.primaryTint },
  info: { fg: colors.info, bg: colors.infoTint },
  alert: { fg: colors.alertText, bg: colors.alertTint },
  agency: { fg: colors.agency, bg: colors.agencyTint },
};
