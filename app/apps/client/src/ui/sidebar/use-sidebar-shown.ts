import { useIsPhone } from '~/hooks/useIsPhone'
import { useIsStandalone } from '~/hooks/useIsStandalone'

/**
 * Whether the sidebar is on screen beside the page: a wider window, not a
 * page's own window. On a phone it is a drawer, closed while the page shows.
 */
export function useSidebarShown(): boolean {
  const isPhone = useIsPhone()
  const isStandalone = useIsStandalone()
  return !isPhone && !isStandalone
}
