import type { SidebarConfiguration } from '~/features/sidebar-config'
import { nativeWindowOf } from '~/features/sidebar-config/utils/nativeWindowOf'
import type { SidebarPageTarget } from '~/ui/sidebar/openPageElsewhere'
import type { MixingView } from '../../types'
import { mixingViewPath } from '../../utils/mixingViewPath'

/** A tab as a page of its own: its window's address, which shows just that page, its title, and whether it always opens there. */
export function tabTarget(
  view: MixingView,
  label: string,
  config: SidebarConfiguration | undefined,
): SidebarPageTarget {
  const pageId = `mixing-${view}`
  const path = mixingViewPath(view)
  return {
    pageId,
    label,
    to: `${path}${path.includes('?') ? '&' : '?'}alone=true`,
    nativeWindowSettings: nativeWindowOf(config, pageId),
  }
}
