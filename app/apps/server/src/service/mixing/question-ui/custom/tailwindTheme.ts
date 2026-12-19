import { LIGHT_TOKENS } from '../../pages/pageTokens'

const colors = Object.keys(LIGHT_TOKENS)
  .map((name) => `--color-${name}: var(--ch-${name});`)
  .join('\n  ')

/**
 * The Tailwind entry for agent-made components: Tailwind's spacing, type and
 * layout, but colours only from Church Hub's tokens (bg-panel, text-fg,
 * border-line…), so palette classes like bg-gray-800 make nothing; `dark:`
 * follows the frame's data-theme.
 */
export const TAILWIND_ENTRY = `@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme);
@theme {
  --color-*: initial;
  --color-white: #ffffff;
  --color-black: #000000;
  --color-transparent: transparent;
  --color-current: currentColor;
  ${colors}
  --font-sans: Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
}
@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));
@import "tailwindcss/preflight.css" layer(base);
@import "tailwindcss/utilities.css" layer(utilities);
`
