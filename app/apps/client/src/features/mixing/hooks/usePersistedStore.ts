import { useSyncExternalStore } from 'react'

import type { PersistedStore } from '../utils/createPersistedStore'

/** A shared device setting's value, and how to change it. */
export function usePersistedStore<T>(
  store: PersistedStore<T>,
): [T, (next: T) => void] {
  const value = useSyncExternalStore(store.subscribe, store.get, store.get)
  return [value, store.set]
}
