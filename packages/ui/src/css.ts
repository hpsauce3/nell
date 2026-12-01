import { colors, fonts, radius, sizes, space, type Mode } from "./tokens.js";

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

function sizeVars(mode: Mode): string {
  const s = sizes[mode];
  return [
    `  --nell-text-body: ${s.body}px;`,
    `  --nell-text-small: ${s.small}px;`,
    `  --nell-text-heading: ${s.heading}px;`,
    `  --nell-text-title: ${s.title}px;`,
    `  --nell-text-button: ${s.button}px;`,
    `  --nell-min-target: ${s.minTarget}px;`,
    `  --nell-pad: ${s.pad}px;`,
    `  --nell-line-height: ${s.lineHeight};`,
  ].join("\n");
}

/** CSS custom properties for the web app. Carer sizes by default; wrap caree views in `.nell-caree`. */
export function tokensCss(): string {
  const colorVars = Object.entries(colors)
    .map(([k, v]) => `  --nell-${kebab(k)}: ${v};`)
    .join("\n");
  const spaceVars = Object.entries(space)
    .map(([k, v]) => `  --nell-space-${k}: ${v}px;`)
    .join("\n");
  return `/* GENERATED from packages/ui/src/tokens.ts. Do not edit. */
:root {
${colorVars}
${spaceVars}
  --nell-radius-card: ${radius.card}px;
  --nell-radius-button: ${radius.button}px;
  --nell-radius-pill: ${radius.pill}px;
  --nell-heading-tracking: ${fonts.headingLetterSpacing}em;
${sizeVars("carer")}
}

.nell-carer {
${sizeVars("carer")}
}

.nell-caree {
${sizeVars("caree")}
}

/* Apply the scope's body size, not just its variables (inherited values resolve at the parent). */
.nell-carer,
.nell-caree {
  font-size: var(--nell-text-body);
  line-height: var(--nell-line-height);
}
`;
}
