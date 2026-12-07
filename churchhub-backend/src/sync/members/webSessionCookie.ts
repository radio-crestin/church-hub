import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { adminPublicBase } from '../../admin/adminPublicBase'
import type { Bindings } from '../../types'

/** Sent as __Secure-chweb: HttpOnly, Secure, SameSite=Strict, the member routes' path only. */
const COOKIE = 'chweb'

type WithBindings = { Bindings: Bindings }

/** A base's path prefix as the browser sees it (`/api`), '' for none. */
const prefixOf = (base: string | undefined) =>
  base ? new URL(base.trim()).pathname.replace(/\/+$/, '') : ''

/** The member routes under a base's prefix: where the session cookie lives. */
export const memberPathUnder = (prefix: string) => `${prefix}/sync/member`

/**
 * The prefix of the base the panel is on (its path without `/admin`), for
 * the panel's own requests: e.g. `/api` for `/api/admin`.
 */
export const prefixOfPanel = (panelPath: string) => panelPath.replace(/\/admin$/, '')

/**
 * The admin panel's path when it is served on this request's public base
 * (ADMIN_PUBLIC_BASE), so its cookie can be set from here; null otherwise.
 */
export function panelPathOnThisBase(env: Bindings): string | null {
  const panelBase = adminPublicBase(env)
  if (!panelBase || !env.PUBLIC_BASE_URL) return null
  const base = new URL(env.PUBLIC_BASE_URL.trim())
  const thisBase = `${base.origin}${prefixOf(env.PUBLIC_BASE_URL)}`
  return thisBase === panelBase ? `${prefixOf(panelBase)}/admin` : null
}

/**
 * The web session's cookie, scoped to the member routes of the base the
 * request came through (`/api/sync/member` on the hub), so no other page of
 * the host is sent it.
 */
export function setWebSessionCookie<E extends WithBindings>(
  c: Context<E>,
  token: string,
  maxAge: number,
  path = memberPathUnder(prefixOf(c.env.PUBLIC_BASE_URL))
) {
  setCookie(c, COOKIE, token, {
    prefix: 'secure',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    path,
    maxAge,
  })
}

export const readWebSessionCookie = <E extends WithBindings>(c: Context<E>) =>
  getCookie(c, COOKIE, 'secure')

export function deleteWebSessionCookie<E extends WithBindings>(
  c: Context<E>,
  path = memberPathUnder(prefixOf(c.env.PUBLIC_BASE_URL))
) {
  deleteCookie(c, COOKIE, { prefix: 'secure', path, secure: true })
}
