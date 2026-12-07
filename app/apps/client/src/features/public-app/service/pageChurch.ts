import { setStorageScope } from '~/utils/storageScope'
import { type ChurchBinding, listChurchBindings } from './churchBinding'

/**
 * The church this page runs, apart from the browser's active one: another
 * tab may open another church (its address names it) and make that one
 * active, so what this page shows, leaves or reconnects to is read here.
 */
let started: string | null = null
/** The church the address asked for (`/<slug>/…`), before the page starts it. */
let requested: string | null = null

const keptBinding = (churchId: string | null) =>
  listChurchBindings().find((binding) => binding.churchId === churchId) ?? null

/** Set by openChurchPage: this page starts that church, not the active one. */
export function requestChurch(churchId: string) {
  requested = churchId
}

/** The kept church the address asked this page to start, if any. */
export const requestedChurch = (): ChurchBinding | null =>
  keptBinding(requested)

/** Set as the page starts its church (startChurch). */
export function setPageChurch(churchId: string) {
  started = churchId
  setStorageScope(churchId)
}

/** The church this page runs; null for a guest (or before it starts). */
export const pageChurch = (): ChurchBinding | null => keptBinding(started)
