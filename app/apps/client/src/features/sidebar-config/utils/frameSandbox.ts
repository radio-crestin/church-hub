/**
 * The sandbox of a custom page's iframe:
 * - allow-scripts: the sites are apps (calendars, players) that need script
 * - allow-same-origin: their own cookies and storage, so a sign-in holds
 *   (Google Docs, a calendar) and players work (YouTube); only for another
 *   origin, as on this one the frame could script the app. Where the frame
 *   ends up can't be known here (a site may redirect it), so the app's own
 *   origin never shows itself in a frame: the hub's pages, its backend and
 *   its files (/cdn) all send frame-ancestors 'none' (the landing's /demo
 *   aside, framed by the hub's own pages), and /cdn serves a stored file as
 *   a sandboxed download (e2e: custom-page-redirect-to-hub)
 * - allow-popups, allow-popups-to-escape-sandbox: their links that open a tab
 * - allow-forms: their sign-in and search forms
 * - allow-downloads: a bulletin or a PDF they offer
 */
export function frameSandbox(url: string): string {
  const flags = [
    'allow-scripts',
    'allow-popups',
    'allow-popups-to-escape-sandbox',
    'allow-forms',
    'allow-downloads',
  ]
  if (new URL(url).origin !== window.location.origin) {
    flags.unshift('allow-same-origin')
  }
  return flags.join(' ')
}
