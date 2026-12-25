/**
 * What a browser or phone keeps per church (it keeps several churches): the
 * key carries the church's id. Ids mean nothing in another database, and
 * the church computer's isn't this device's own copy: `scopedKey` tells
 * them apart too. Unset on the desktop and for a guest: the plain key.
 */
let church: string | null = null
let isOwnCopy = false

/** Set as the page starts its church (setPageChurch). */
export function setStorageScope(churchId: string) {
  church = churchId
}

/** Set as the church runs on this device's own copy (setAppRuntime). */
export function setStorageOnOwnCopy(ownCopy: boolean) {
  isOwnCopy = ownCopy
}

/** `key`, for the church this page runs, on whichever server. */
export const churchScopedKey = (key: string) =>
  church ? `${key}:${church}` : key

/** `key`, for the database this page runs on: what holds its ids. */
export const scopedKey = (key: string) =>
  church && isOwnCopy ? `${churchScopedKey(key)}:own` : churchScopedKey(key)
