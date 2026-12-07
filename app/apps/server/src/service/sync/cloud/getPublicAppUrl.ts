import { HUB_URL } from '../../backend/hubUrl'

/**
 * The public web app (the client built as a PWA) that join, song, screen
 * and church links open: the hub's root. A church that hosts its own, and
 * the tests, point CHURCH_HUB_PUBLIC_APP_URL at theirs. Links made before
 * (church-hub.pages.dev, church-hub.radiocrestin.ro) keep working there.
 */
export function getPublicAppUrl(): string {
  return (process.env.CHURCH_HUB_PUBLIC_APP_URL || HUB_URL).replace(/\/+$/, '')
}
