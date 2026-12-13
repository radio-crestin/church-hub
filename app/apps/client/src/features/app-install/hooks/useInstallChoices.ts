import { useSyncExternalStore } from 'react'

import { isTauri } from '~/config'
import { installPromptStore } from '../service/installPromptStore'
import { isStandalone } from '../utils/isStandalone'
import { onPhone } from '../utils/onPhone'
import { type WebInstallWay, webInstallWay } from '../utils/webInstallWay'

export interface InstallChoices {
  /** The desktop app: on a computer only (the store apps aren't public yet). */
  native: boolean
  /** The web app, where this browser can install it. */
  web: WebInstallWay | null
}

/**
 * What this device can install; null when nothing: inside the app, in the
 * installed web app, or on a phone whose browser can't install it.
 */
export function useInstallChoices(): InstallChoices | null {
  const offer = useSyncExternalStore(
    installPromptStore.subscribe,
    installPromptStore.get,
  )
  if (isTauri() || isStandalone()) return null
  const native = !onPhone()
  const web = webInstallWay({
    canPrompt: offer !== null,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  })
  return native || web ? { native, web } : null
}
