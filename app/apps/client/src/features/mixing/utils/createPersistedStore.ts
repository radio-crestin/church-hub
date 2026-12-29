import { createLogger } from '~/utils/logger'
import { saveShared } from '~/utils/sharedStorage'

const logger = createLogger('app:mixing')

export interface PersistedStore<T> {
  get: () => T
  set: (next: T) => void
  subscribe: (onChange: () => void) => () => void
}

interface PersistedStoreOptions {
  /** Changed in one window, it changes in the app's others too (its key is one of sharedStorage's). Not for what each window shows of its own, such as the open mixer. */
  isSameInWindows?: boolean
}

/**
 * A setting of this device (localStorage), shared by every component that
 * shows or changes it: Mixing's settings and the workspace stay in step.
 * `parse` turns what was stored into a value, or the fallback.
 */
export function createPersistedStore<T>(
  key: string,
  parse: (raw: unknown) => T,
  { isSameInWindows = false }: PersistedStoreOptions = {},
): PersistedStore<T> {
  const listeners = new Set<() => void>()
  let value: T | undefined

  const read = (): T => {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(key)
    } catch (error) {
      logger.warn('Reading a Mixing setting failed', {
        key,
        error: String(error),
      })
    }
    if (raw === null) return parse(undefined)
    try {
      return parse(JSON.parse(raw))
    } catch {
      // A plain string from before settings were JSON ("standard") reads as itself.
      return parse(raw)
    }
  }

  const tellListeners = () => {
    for (const listener of listeners) listener()
  }

  if (isSameInWindows)
    window.addEventListener('storage', (event) => {
      if (event.key !== key) return
      value = read()
      tellListeners()
    })

  return {
    get: () => {
      value ??= read()
      return value
    },
    set: (next) => {
      value = next
      try {
        const saved = JSON.stringify(next)
        if (isSameInWindows) saveShared(key, saved)
        else localStorage.setItem(key, saved)
      } catch (error) {
        // Storage unavailable: the setting holds until the page is left.
        logger.warn('Saving a Mixing setting failed', {
          key,
          error: String(error),
        })
      }
      tellListeners()
    },
    subscribe: (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
  }
}
