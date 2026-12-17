import { createLogger } from '~/utils/logger'

const logger = createLogger('app:mixing')

export interface PersistedStore<T> {
  get: () => T
  set: (next: T) => void
  subscribe: (onChange: () => void) => () => void
}

/**
 * A setting of this device (localStorage), shared by every component that
 * shows or changes it: Mixing's settings and the workspace stay in step.
 * `parse` turns what was stored into a value, or the fallback.
 */
export function createPersistedStore<T>(
  key: string,
  parse: (raw: unknown) => T,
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

  return {
    get: () => {
      value ??= read()
      return value
    },
    set: (next) => {
      value = next
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch (error) {
        // Storage unavailable: the setting holds until the page is left.
        logger.warn('Saving a Mixing setting failed', {
          key,
          error: String(error),
        })
      }
      for (const listener of listeners) listener()
    },
    subscribe: (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
  }
}
