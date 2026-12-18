/**
 * Every page's Content Security Policy, the first element of its <head>:
 * inline scripts and styles only, no network at all. Its one way to data is
 * churchHub.read, which asks the app (pageBridge.ts).
 */
export const PAGE_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'"
