/**
 * The spec files the `webkit` project runs besides Chromium
 * (playwright.config.ts says why). GitHub's parts keep them together
 * (scripts/e2e-shard.ts), so only one part per system installs WebKit.
 */
export const WEBKIT_SPECS =
  /(preview-matches-projection|song-print-export|\/select|linux-web-view)\.spec\.ts/
