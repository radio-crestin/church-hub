import { churchBase } from './appHome'
import type { ChurchBinding } from './churchBinding'

const BASE = import.meta.env.BASE_URL
/** An app path: letters, digits and `._~%/-` only (no scheme, host or backslash). */
const APP_PATH = /^\/[A-Za-z0-9._~%/-]*$/
/** A set of a church's songs, on its public page (`/<slug>/s/<sourceId>`). */
const LIBRARY_PATH = /^\/s\/[^/]+\/?$/

/**
 * `path` (with `search`) when it is one the app may go to under a church's
 * address: a plain path, never `//` nor `..`, its query re-written. Null
 * otherwise. Whatever comes from an address or the session's storage goes
 * through here, so it can only ever lead within this web app.
 */
export function safeAppPath(path: string, search = ''): string | null {
  if (!APP_PATH.test(path) || path.includes('//')) return null
  if (path.split('/').includes('..')) return null
  const query = new URLSearchParams(search).toString()
  return query ? `${path}?${query}` : path
}

/** `rest` as `safeAppPath` checks it (`/songs/12?x=1`). */
export function safeRest(rest: string): string | null {
  const at = rest.indexOf('?')
  return at < 0
    ? safeAppPath(rest)
    : safeAppPath(rest.slice(0, at), rest.slice(at + 1))
}

/**
 * The app page the address asks for under the church's (`/<slug>/songs/12`
 * → `/songs/12`): null for the church's page itself, a set of its songs,
 * or a path the app wouldn't go to. Read before anything moves the address.
 */
export function appPathAsked(slug: string): string | null {
  const { pathname, search } = window.location
  const rest = pathname.slice(BASE.length + slug.length)
  if (rest === '' || rest === '/' || LIBRARY_PATH.test(rest)) return null
  return safeAppPath(rest, search)
}

/** That app page in a church's app: under its address (`/<slug>/songs/12`). */
export const churchAddressOf = (
  binding: Pick<ChurchBinding, 'slug'>,
  rest: string,
) => `${churchBase(binding)}${rest.replace(/^\//, '')}`

/** Pages every church's app has: switching church stays on them. */
const SHARED_PAGES = new Set([
  'admin',
  'bible',
  'dashboard',
  'gallery',
  'live-translation',
  'livestream',
  'livestream-videos',
  'music',
  'notifications',
  'present',
  'schedules',
  'song-key',
  'songs',
])

/**
 * The page to open in another church, from the route open here: the same
 * page when every church has it (`/songs`, `/settings/cloud`), its list
 * for one of this church's own (`/songs/12` → `/songs`), else none (the
 * church's home).
 */
export function samePageIn(route: string): string | undefined {
  const [first, second] = route.split('/').filter(Boolean)
  if (first === 'settings') {
    return second && !/\d/.test(second) ? `/settings/${second}` : '/settings'
  }
  return first && SHARED_PAGES.has(first) ? `/${first}` : undefined
}
