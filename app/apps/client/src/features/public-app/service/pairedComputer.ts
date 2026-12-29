import type { ComputerWays } from '~/features/direct-link/types'

/**
 * A church computer this browser connects to by its code (`/pair`), with no
 * Church Hub Cloud between: kept in local storage, as a church's binding is.
 */
export interface PairedComputer extends ComputerWays {
  /** Its place in the address (`/pc/<id>/…`), from its certificate. */
  id: string
  /** The account this browser is signed in to; null: signed out. */
  token: string | null
}

const STORAGE_KEY = 'church-hub-paired-computers'
const PAGE = /^\/?pc\/([a-z0-9]{12})(?:\/|$)/

export function listPairedComputers(): PairedComputer[] {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
}

const store = (computers: PairedComputer[]) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify(computers))

/** Keeps a computer, the one last used first. */
export function savePairedComputer(computer: PairedComputer): void {
  const others = listPairedComputers().filter(({ id }) => id !== computer.id)
  store([computer, ...others])
}

export function removePairedComputer(id: string): void {
  store(listPairedComputers().filter((computer) => computer.id !== id))
}

/** The same computer has the same id, whichever code it was paired by. */
export const computerId = (fingerprint: string): string =>
  fingerprint.replace(/:/g, '').slice(0, 12).toLowerCase()

/** Where a paired computer's app lives (`/pc/<id>/`). */
export const computerBase = (id: string): string =>
  `${import.meta.env.BASE_URL}pc/${id}/`

/** The paired computer this address is of, or null. */
export function computerOfPage(
  pathname: string = window.location.pathname,
): PairedComputer | null {
  const base = import.meta.env.BASE_URL
  if (!pathname.startsWith(base)) return null
  const id = PAGE.exec(pathname.slice(base.length))?.[1]
  if (!id) return null
  return listPairedComputers().find((computer) => computer.id === id) ?? null
}

/** Whether an address is a paired computer's, known to this browser or not. */
export function isComputerPage(
  pathname: string = window.location.pathname,
): boolean {
  const base = import.meta.env.BASE_URL
  return pathname.startsWith(base) && PAGE.test(pathname.slice(base.length))
}

/** Whether this address is a church computer's code (`/pair#…`). */
export const isPairPage = (
  pathname: string = window.location.pathname,
): boolean => pathname.replace(/\/+$/, '') === `${import.meta.env.BASE_URL}pair`
