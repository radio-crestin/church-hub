import type { Bindings } from '../types'

/**
 * Every public base this service answers on: PUBLIC_BASE_URL first (the one
 * new links name), then PUBLIC_BASE_URL_ALIASES (comma-separated, e.g. an
 * older host that clients still call). A base is an origin with an optional
 * path prefix, e.g. `https://hub.example.org/api`.
 */
export function readPublicBases(
  env: Pick<Bindings, 'PUBLIC_BASE_URL' | 'PUBLIC_BASE_URL_ALIASES'>
): URL[] {
  return [env.PUBLIC_BASE_URL, ...(env.PUBLIC_BASE_URL_ALIASES ?? '').split(',')]
    .map((base) => base?.trim().replace(/\/+$/, ''))
    .filter((base): base is string => !!base)
    .map((base) => new URL(base))
}
