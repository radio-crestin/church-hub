/** The public base a request came through, and its path inside that base. */
export interface PublicBaseMatch {
  /** The base, without a trailing slash: `https://hub.example.org/api`. */
  base: string
  /** The request's path with the base's prefix removed: `/sync/churches`. */
  innerPath: string
}

/**
 * Which configured base a request arrived on: same host, and its path inside
 * the base's prefix (`/api` matches `/api` and `/api/…`, never `/apix`).
 * The first match wins; null when none does (a probe on the pod's address).
 */
export function matchPublicBase(bases: URL[], url: URL): PublicBaseMatch | null {
  for (const base of bases) {
    if (base.host !== url.host) continue
    const prefix = base.pathname.replace(/\/+$/, '')
    if (prefix && url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) {
      continue
    }
    return {
      base: `${base.origin}${prefix}`,
      innerPath: url.pathname.slice(prefix.length) || '/',
    }
  }
  return null
}
