import { useSearch } from '@tanstack/react-router'

/** A page opened in a window of its own (`?standalone=true`): no sidebar around it. */
export function useIsStandalone(): boolean {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  return search?.standalone === 'true' || search?.standalone === true
}
