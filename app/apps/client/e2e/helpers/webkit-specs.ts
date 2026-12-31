/**
 * The spec files the `webkit` project runs besides Chromium
 * (playwright.config.ts says why).
 */
export const WEBKIT_SPECS =
  /(preview-matches-projection|song-print-export|\/select|linux-web-view|web-page-volume)\.spec\.ts/

/** Those that start WebKit themselves, in the `chromium` project. */
const STARTS_WEBKIT = /\/chat-crypto-engines\.spec\.ts/

/**
 * Whether a spec file (`/name.spec.ts`) needs WebKit installed. GitHub's
 * parts keep these together (scripts/e2e-shard.ts), so only one part per
 * system installs it.
 */
export const needsWebkit = (file: string): boolean =>
  WEBKIT_SPECS.test(file) || STARTS_WEBKIT.test(file)
