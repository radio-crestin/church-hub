import { useEffect, useState } from 'react'

/**
 * A view's state kept in the page's history under `key`: `open` adds an
 * entry, so the phone's Back (and `back`) returns to the previous view.
 */
export function useHistoryState<T>(key: string, initial: T) {
  const read = (state: unknown) =>
    ((state as Record<string, T> | null)?.[key] ?? initial) as T
  const [value, setValue] = useState<T>(() => read(window.history.state))

  useEffect(() => {
    const onPop = (event: PopStateEvent) => setValue(read(event.state))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  })

  const open = (next: T) => {
    window.history.pushState({ ...window.history.state, [key]: next }, '')
    setValue(next)
  }
  return [value, open, () => window.history.back()] as const
}
