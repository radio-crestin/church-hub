import { useSyncExternalStore } from 'react'

/**
 * How the search for the church computer goes, behind the app:
 * - `looking`: the first look since the app opened, no answer yet
 * - `notFound`: it doesn't answer; looked for again now and then
 * - `found`: the app runs on it
 */
export type PcSearch = 'looking' | 'notFound' | 'found'

let search: PcSearch = 'found'
const listeners = new Set<() => void>()

export function setPcSearch(next: PcSearch): void {
  if (next === search) return
  search = next
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The same, for code outside React. */
export const pcSearchNow = (): PcSearch => search

/** Looks for the church computer on this page; null where nothing looks for it. */
let look: (() => Promise<boolean>) | null = null

/** Set by what looks for the computer behind the app; null once it is found. */
export function setLookForPc(next: typeof look): void {
  look = next
}

/**
 * The church computer, looked for now (the user asked): true once the app
 * runs on it, false while it doesn't answer.
 */
export const lookForPc = async (): Promise<boolean> => (await look?.()) ?? false

export const usePcSearch = (): PcSearch =>
  useSyncExternalStore(subscribe, () => search)
