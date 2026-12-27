import type { ComponentProps, HTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import { useSidebarConfig } from '~/features/sidebar-config'
import { nativeWindowOf } from '~/features/sidebar-config/utils/nativeWindowOf'
import type { SidebarPageTarget } from '~/ui/sidebar/openPageElsewhere'
import { SidebarSubmenu } from '~/ui/sidebar/sidebar-submenu'
import { MixingSidebarViewLink } from './MixingSidebarViewLink'
import { useCurrentMixingView } from '../../hooks/useCurrentMixingView'
import { useVisibleMixingViews } from '../../hooks/useVisibleMixingViews'
import { mixingViewPath } from '../../utils/mixingViewPath'

interface MixingSidebarSubmenuProps
  extends Omit<ComponentProps<typeof SidebarSubmenu>, 'label' | 'children'> {
  /** The sidebar shows icons only: so do the views. */
  isCollapsed: boolean
  /** Mixing's own name in the sidebar. */
  pageLabel: string
  /** Opens a view's right-click menu, the pages' own. */
  menuTriggerProps: (view: SidebarPageTarget) => HTMLAttributes<HTMLElement>
  /** A view was followed: the phone's menu closes. */
  onNavigate: () => void
}

/** Mixing's views in the sidebar, in their order (the keys 1-7): one place to switch them. */
export function MixingSidebarSubmenu({
  submenu,
  isCollapsed,
  pageLabel,
  menuTriggerProps,
  onNavigate,
}: MixingSidebarSubmenuProps) {
  const { t } = useTranslation('sidebar')
  const { config } = useSidebarConfig()
  const current = useCurrentMixingView()
  const views = useVisibleMixingViews(current ?? undefined)
  return (
    <SidebarSubmenu submenu={submenu} label={t('mixingViews.label')}>
      {views.map((view) => {
        const pageId = `mixing-${view}`
        const name = t(`mixingViews.${view}`)
        const target: SidebarPageTarget = {
          pageId,
          // Its window's title: a view's name alone ("Recordings") could be a page's.
          label: `${pageLabel} · ${name}`,
          to: mixingViewPath(view),
          nativeWindowSettings: nativeWindowOf(config, pageId),
        }
        return (
          <MixingSidebarViewLink
            key={view}
            view={view}
            name={name}
            target={target}
            menuTriggerProps={menuTriggerProps(target)}
            isCurrent={view === current}
            isCollapsed={isCollapsed}
            onNavigate={onNavigate}
          />
        )
      })}
    </SidebarSubmenu>
  )
}
