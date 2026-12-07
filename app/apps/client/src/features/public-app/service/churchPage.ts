import { APP_ROUTE_SEGMENTS } from './appRouteSegments'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'

/** One of the church's public song libraries (a share). */
export interface PublicSource {
  sourceId: string
  name: string
  manifestUrl: string
}

export interface PublicProgram {
  title: string
  date: string | null
  items: { title: string }[]
}

/** A church's public page (the backend's GET /sync/public/churches/:slug). */
export interface PublicChurch {
  /** SHA-256 of `church-page:<churchId>`: this device's church, when it matches. */
  churchMatch: string
  name: string
  city: string
  country: string
  /** Its current slug: an old one leads here too. */
  slug: string
  sources: PublicSource[]
  programs: PublicProgram[]
}

/** One of the church's shared libraries (a set of songs), on its page. */
export interface ChurchLibrary {
  sourceId: string
  manifestUrl: string
}

export type ChurchPageResult =
  | {
      kind: 'found'
      church: PublicChurch
      /**
       * A set of songs the address asked for (`/<slug>/s/<sourceId>`):
       * null when it is no longer shared; absent when none was asked for.
       */
      library?: ChurchLibrary | null
    }
  | { kind: 'notFound'; slug: string }
  | { kind: 'offline'; slug: string }

const BASE = import.meta.env.BASE_URL
/** Lower-case words joined by hyphens: a slug always has two words or more. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)+$/

/**
 * Whether `slug` is one a church can have; anything else (from a sync
 * service a link named, say) never goes into an address.
 */
export const isChurchSlug = (slug: string | null | undefined): slug is string =>
  !!slug && slug.length <= 60 && SLUG.test(slug)

/**
 * The slug when the page's path starts with one (`/<slug>`, `/<slug>/…`);
 * never one of the app's own routes, though some look like a slug
 * (`/song-key`).
 */
export function churchSlugOfPath(
  pathname = window.location.pathname,
): string | null {
  if (!pathname.startsWith(BASE)) return null
  const first = pathname.slice(BASE.length).split('/')[0] ?? ''
  if (APP_ROUTE_SEGMENTS.has(first)) return null
  return isChurchSlug(first) ? first : null
}

/** The church a slug leads to, from the current backend. */
export async function fetchPublicChurch(
  slug: string,
): Promise<ChurchPageResult> {
  try {
    const response = await fetch(
      `${CURRENT_BACKEND_URL}/sync/public/churches/${encodeURIComponent(slug)}`,
    )
    if (response.status === 404) return { kind: 'notFound', slug }
    if (!response.ok) return { kind: 'offline', slug }
    return { kind: 'found', church: (await response.json()) as PublicChurch }
  } catch {
    return { kind: 'offline', slug }
  }
}

/** A set of songs the church shared, by its id; null when it isn't (any more). */
export async function fetchChurchLibrary(
  slug: string,
  sourceId: string,
): Promise<ChurchLibrary | null> {
  try {
    const response = await fetch(
      `${CURRENT_BACKEND_URL}/sync/public/churches/${encodeURIComponent(slug)}/libraries/${encodeURIComponent(sourceId)}`,
    )
    return response.ok ? ((await response.json()) as ChurchLibrary) : null
  } catch {
    return null
  }
}

/** SHA-256 hex of `church-page:<churchId>`, as the backend computes it. */
export async function churchMatchOf(churchId: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`church-page:${churchId}`),
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}
