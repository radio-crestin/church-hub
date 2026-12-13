/** A shared screen (`/watch`), a shared song (`/song/<id>`), an invite (`/join`). */
const STANDALONE_PAGE = /^\/(?:watch|join|song\/[0-9a-f]{32})\/?$/

/**
 * Whether an app address is a page that needs no church computer: what
 * was shared reaches the phone through Church Hub's backend, so it opens
 * before (and without) the app connecting, paired or not; an invite
 * connects the phone itself.
 */
export const isStandalonePage = (pathname: string) =>
  STANDALONE_PAGE.test(pathname)
