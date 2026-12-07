/**
 * The public web app (the client built as a PWA) that join links, song
 * links and churches' pages (`<web app>/<slug>`) open: Church Hub's hub
 * host. A church that hosts its own, and the tests, point
 * CHURCH_HUB_PUBLIC_APP_URL at theirs.
 */
export function getPublicAppUrl(): string {
  return (
    process.env.CHURCH_HUB_PUBLIC_APP_URL || 'https://hub.radiocrestin.ro'
  ).replace(/\/+$/, '')
}
