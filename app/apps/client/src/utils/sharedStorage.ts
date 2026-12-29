import { emit, emitTo, listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'

import { isMobile, isTauri } from '~/config'
import { createLogger } from './logger'

const logger = createLogger('app:windows')

/** What this device keeps for all of the app's windows. */
const SHARED_KEYS = [
  'mixing-tabs',
  'mixing-strip-size',
  'page-windows-left-open',
]

const CHANGED = 'shared-storage-changed'
const ASKED = 'shared-storage-asked'
const MAIN = 'main'

interface Changed {
  key: string
  value: string | null
  /** The window it was changed in. */
  from: string
}

const isDesktopApp = () => isTauri() && !isMobile()

/** Saves one of the shared keys, and tells the desktop app's other windows. */
export function saveShared(key: string, value: string): void {
  localStorage.setItem(key, value)
  if (!isDesktopApp()) return
  const changed: Changed = { key, value, from: getCurrentWindow().label }
  emit(CHANGED, changed).catch((error) =>
    logger.warn('Telling the other windows failed', error),
  )
}

/**
 * Keeps this window's storage as the others have it. Browser tabs share one,
 * which tells each of a change (`storage`). The desktop app's main window has
 * an address of its own, so a storage of its own: there the windows tell each
 * other, one that opens asks the main one, and what follows `storage` hears of
 * it the same way.
 */
export async function followSharedStorage(): Promise<void> {
  if (!isDesktopApp()) return
  const own = getCurrentWindow().label
  await listen<Changed>(CHANGED, ({ payload: { key, value, from } }) => {
    if (from === own || !SHARED_KEYS.includes(key)) return
    if (localStorage.getItem(key) === value) return
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
  })
  if (own !== MAIN) {
    await emitTo(MAIN, ASKED, own)
    return
  }
  await listen<string>(ASKED, ({ payload: asking }) => {
    for (const key of SHARED_KEYS) {
      const changed = { key, value: localStorage.getItem(key), from: own }
      void emitTo(asking, CHANGED, changed)
    }
  })
}
