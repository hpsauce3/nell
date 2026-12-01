import { describe, expect, test } from "vitest";
import { contrastRatio } from "./contrast.js";
import { tokensCss } from "./css.js";
import { colors, sizes, tones } from "./tokens.js";

describe("caree and carer size rules (CLAUDE.md non-negotiable 5)", () => {
  test("caree text is never below 22px", () => {
    const { body, small, heading, title, button } = sizes.caree;
    for (const px of [body, small, heading, title, button]) expect(px).toBeGreaterThanOrEqual(22);
  });
  test("caree headings are 28–34px and buttons 22–26px (HANDOFF §9)", () => {
    expect(sizes.caree.heading).toBeGreaterThanOrEqual(28);
    expect(sizes.caree.title).toBeLessThanOrEqual(34);
    expect(sizes.caree.button).toBeGreaterThanOrEqual(22);
    expect(sizes.caree.button).toBeLessThanOrEqual(26);
  });
  test("touch targets: caree ≥ 64px, carer ≥ 44px", () => {
    expect(sizes.caree.minTarget).toBeGreaterThanOrEqual(64);
    expect(sizes.carer.minTarget).toBeGreaterThanOrEqual(44);
  });
  test("carer body is 15–17px (HANDOFF §9)", () => {
    expect(sizes.carer.body).toBeGreaterThanOrEqual(15);
    expect(sizes.carer.body).toBeLessThanOrEqual(17);
  });
});

describe("colour contrast meets WCAG AA (4.5:1) for every text pairing we use", () => {
  const pairs: [string, string, string][] = [
    ["ink on ground", colors.ink, colors.ground],
    ["muted on ground", colors.muted, colors.ground],
    ["muted on white", colors.muted, colors.surface],
    ["white on primary button", colors.onPrimary, colors.primary],
    ["white on pressed primary", colors.onPrimary, colors.primaryHover],
    ["white on alert button", colors.onPrimary, colors.alert],
    ["primary on white (secondary button)", colors.primary, colors.surface],
    ["primary on ground", colors.primary, colors.ground],
    ...Object.entries(tones).map(
      ([name, t]) => [`${name} pill`, t.fg, t.bg] as [string, string, string],
    ),
  ];
  test.each(pairs)("%s", (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("web CSS variables", () => {
  const css = tokensCss();
  test("exposes every colour", () => {
    expect(css).toContain("--nell-primary: #0E6B5C;");
    expect(css).toContain("--nell-alert-text: #9A3A0C;");
  });
  test("mode classes apply their body size, not just the variables", () => {
    expect(css).toMatch(/\.nell-carer,\s*\.nell-caree \{[^}]*font-size: var\(--nell-text-body\);/s);
  });
  test("caree class switches to caree sizes", () => {
    expect(css).toMatch(
      /\.nell-caree \{[^}]*--nell-text-body: 22px;[^}]*--nell-min-target: 64px;/s,
    );
  });
});
