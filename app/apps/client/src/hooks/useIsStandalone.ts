import { useSearch } from '@tanstack/react-router'

/** A page opened in a window of its own (`?standalone=true`): no sidebar around it. */
export function useIsStandalone(): boolean {
  return useSearch({
    strict: false,
    select: (search) => {
      const { standalone } = search as { standalone?: unknown }
      return standalone === 'true' || standalone === true
    },
  })
}
