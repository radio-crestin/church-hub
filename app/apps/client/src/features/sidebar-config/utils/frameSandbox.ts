/**
 * The sandbox of a custom page's iframe:
 * - allow-scripts: the sites are apps (calendars, players) that need script
 * - allow-same-origin: their own cookies and storage, so a sign-in holds;
 *   only for another origin, as on this one the frame could script the app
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
