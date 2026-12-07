import type { Bindings } from '../types'

/**
 * The base every link this service hands out starts with: PUBLIC_BASE_URL
 * when set (so a forged Host header can't reach a link), else the request's
 * origin. A base may carry a path prefix (`https://hub.example.org/api`),
 * kept here, so `${base}/listen/…` stays on that prefix. No trailing slash.
 */
export function publicBaseUrl(
  env: Pick<Bindings, 'PUBLIC_BASE_URL'>,
  requestUrl: string
): string {
  const base = env.PUBLIC_BASE_URL || new URL(requestUrl).origin
  return base.replace(/\/+$/, '')
}
