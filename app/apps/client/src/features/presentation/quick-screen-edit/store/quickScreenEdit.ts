import { useSyncExternalStore } from 'react'

import { onServerChange } from '~/features/app-runtime/service/serverChange'
import type { QuickScreenEditRequest } from '../types'

/**
 * The screen edited over the page now: one editor for the whole app
 * (QuickScreenEditHost), so it stays open with its unsaved changes whatever
 * happens to the preview it was opened from.
 */
let current: QuickScreenEditRequest | null = null
const listeners = new Set<() => void>()

function set(request: QuickScreenEditRequest | null) {
  current = request
  for (const listener of listeners) listener()
}

export const openQuickScreenEdit = (request: QuickScreenEditRequest) =>
  set(request)

export const closeQuickScreenEdit = () => set(null)
onServerChange({ forget: closeQuickScreenEdit })

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useQuickScreenEditRequest(): QuickScreenEditRequest | null {
  return useSyncExternalStore(subscribe, () => current)
}
