/**
 * Runs before the first paint, so the page opens in the system's theme
 * with no flash. Inline: a CSP allows it by its sha256 hash
 * (app/apps/client/deploy/writeSecurityHeaders.ts computes it).
 */
export const THEME_SCRIPT =
  "document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches)"
