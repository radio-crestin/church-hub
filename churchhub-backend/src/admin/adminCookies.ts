import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Bindings } from '../types'
import { panelPath } from './panelPath'

/**
 * The panel's cookies: `__Secure-` prefixed, HttpOnly, Secure and scoped to
 * the panel's path (so no other page on its host, the web app's or the
 * API's, is ever sent them): the session (SameSite=Strict) and the sign-in
 * in progress (Lax, to survive Google's redirect back).
 */
type WithBindings = { Bindings: Bindings }

export function setPanelCookie<E extends WithBindings>(
  c: Context<E>,
  name: string,
  value: string,
  sameSite: 'Strict' | 'Lax',
  maxAge: number,
  path = panelPath(c.env)
) {
  setCookie(c, name, value, {
    prefix: 'secure',
    httpOnly: true,
    secure: true,
    sameSite,
    path,
    maxAge,
  })
}

export const readPanelCookie = <E extends WithBindings>(c: Context<E>, name: string) =>
  getCookie(c, name, 'secure')

export function deletePanelCookie<E extends WithBindings>(
  c: Context<E>,
  name: string,
  path = panelPath(c.env)
) {
  deleteCookie(c, name, { prefix: 'secure', path, secure: true })
}
