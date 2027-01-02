import { useSyncExternalStore } from 'react'

import { onServerChange } from '~/features/app-runtime/service/serverChange'
import type { ProposeRequest } from '../types'

/**
 * What the propose dialog asks about now: one dialog for the whole app
 * (ProposalsHost), opened from a song, a slide or a verse.
 */
let current: ProposeRequest | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export function openProposeDialog(request: ProposeRequest): void {
  current = request
  emit()
}

export function closeProposeDialog(): void {
  current = null
  emit()
}
onServerChange({ forget: closeProposeDialog })

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useProposeRequest(): ProposeRequest | null {
  return useSyncExternalStore(subscribe, () => current)
}
