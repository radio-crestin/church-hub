import { useSidebarConfig } from '~/features/sidebar-config'
import { useSidebarMenuItems } from '../sidebar/use-sidebar-menu-items'

/**
 * The pages that get a phone tab, in tab order; the rest open from the menu
 * button at the top left. Messages has one, with its unread count: a singer
 * reads it mid-service.
 */
const TAB_ITEM_IDS = ['songs', 'bible', 'chat', 'present', 'music']

/**
 * A phone's tabs: the pages above this user may see and the sidebar
 * configuration shows. None while the configuration loads, so the bar never
 * fills in tab by tab.
 */
export function useMobileTabs() {
  const menuItems = useSidebarMenuItems()
  const { isLoading } = useSidebarConfig()
  if (isLoading) return []
  return TAB_ITEM_IDS.flatMap((id) => {
    const item = menuItems.find((menuItem) => menuItem.id === id)
    return item ? [item] : []
  })
}
