import type { Context } from 'hono'
import type { Bindings } from '../types'
import { panelPath } from './panelPath'

const urlOf = (value: string | undefined) => {
  try {
    return value ? new URL(value) : null
  } catch {
    return null
  }
}

/**
 * A changing call made by the panel's own page: the browser says it is
 * same-origin (Sec-Fetch-Site), its Origin (when sent) is this host, and
 * its Referer (the panel sends it: Referrer-Policy same-origin) is a page
 * under the panel's path, never another page of the same host.
 */
export function isPanelRequest<E extends { Bindings: Bindings }>(c: Context<E>): boolean {
  const host = c.req.header('Host')
  if (c.req.header('Sec-Fetch-Site') !== 'same-origin') return false
  const origin = c.req.header('Origin')
  if (origin && urlOf(origin)?.host !== host) return false
  const referer = urlOf(c.req.header('Referer'))
  const path = panelPath(c.env)
  return (
    referer !== null &&
    referer.host === host &&
    (referer.pathname === path || referer.pathname.startsWith(`${path}/`))
  )
}
