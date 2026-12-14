import { SidebarMusicControl } from './SidebarMusicControl'
import { useCanUseMusic } from '../hooks'

/** The music playing on the church computer, as a row in the sidebar. */
export function SidebarMusic({ isCollapsed }: { isCollapsed: boolean }) {
  return useCanUseMusic() ? (
    <SidebarMusicControl isCollapsed={isCollapsed} />
  ) : null
}
