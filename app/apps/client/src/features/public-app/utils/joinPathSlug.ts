const BASE = import.meta.env.BASE_URL
/** `join`, or a church's `<slug>/join`, under the build's base. */
const JOIN_PATH = /^(?:([a-z0-9]+(?:-[a-z0-9]+)+)\/)?join\/?$/

/**
 * Whether a path is a join link's, and the church's address it names:
 * `/join` (a long link: null) or `/<slug>/join` (a short one: the slug);
 * undefined for any other path.
 */
export function joinPathSlug(pathname: string): string | null | undefined {
  if (!pathname.startsWith(BASE)) return undefined
  const match = pathname.slice(BASE.length).match(JOIN_PATH)
  return match ? (match[1] ?? null) : undefined
}
