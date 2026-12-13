/**
 * Whether the web sign-in was a Church Hub super admin's when its churches
 * were last listed, kept in this browser: the sidebar shows Admin as the
 * app starts without asking the backend (a church's start makes no call
 * to it). Only a hint: the admin page asks, and the backend checks every
 * call.
 */
const KEY = 'church-hub-super-admin'

export function rememberSuperAdmin(superAdmin: boolean): void {
  if (superAdmin) localStorage.setItem(KEY, '1')
  else localStorage.removeItem(KEY)
}

export const rememberedSuperAdmin = (): boolean =>
  localStorage.getItem(KEY) === '1'
