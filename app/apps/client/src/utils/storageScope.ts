/**
 * What a browser keeps per church (the web app keeps several churches, and
 * one church's ids mean nothing in another's database): those keys carry
 * the church's id. Unset on the desktop and for a guest: the plain key.
 */
let scope: string | null = null

/** Set as the web app starts its church (setPageChurch). */
export function setStorageScope(churchId: string) {
  scope = churchId
}

/** `key`, for the church this page runs. */
export const scopedKey = (key: string) => (scope ? `${key}:${scope}` : key)
