const BASE = import.meta.env.BASE_URL
/** `<slug>/join`, or `<slug>/screen/<id>`, under the build's base. */
const SHORT_LINK = /^[a-z0-9]+(?:-[a-z0-9]+)+\/(?:join|screen\/\d+)\/?$/

/**
 * A short join or screen link (`/<slug>/join#t=…`, `/<slug>/screen/<id>#g=…`):
 * the app opens it (joining, or showing the screen), never the church's
 * page. Without a fragment it is the app's own page under the address.
 */
export function isShortLink({ pathname, hash }: URL): boolean {
  return (
    hash.length > 1 &&
    pathname.startsWith(BASE) &&
    SHORT_LINK.test(pathname.slice(BASE.length))
  )
}
