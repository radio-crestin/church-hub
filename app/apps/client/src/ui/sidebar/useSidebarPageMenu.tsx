import { useNavigate } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowUp,
  EyeOff,
  FolderInput,
  PanelLeft,
  Settings,
  SquareArrowOutUpRight,
} from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useSidebarItemChanges } from '~/features/sidebar-config'
import type { SidebarGroupId } from '~/features/sidebar-config/types'
import {
  groupOf,
  isGroupable,
  SIDEBAR_GROUPS,
} from '~/features/sidebar-config/utils/sidebarGroups'
import { usePermissions } from '~/provider/permissions-provider'
import type { ContextMenuContent, ContextMenuItem } from '~/ui/menu'
import {
  openPageElsewhere,
  opensInNativeWindow,
  type SidebarPageTarget,
} from './openPageElsewhere'

/** The settings page a sidebar page has its own section on. */
const PAGE_SETTINGS: Record<string, { to: string; labelKey: string }> = {
  songs: { to: '/settings/songs', labelKey: 'nav.items.songs' },
  bible: { to: '/settings/bible', labelKey: 'nav.items.bible' },
  present: { to: '/settings/screens', labelKey: 'sections.screens.title' },
  livestream: { to: '/settings/livestream', labelKey: 'nav.items.livestream' },
}

export interface SidebarMenuPage extends SidebarPageTarget {
  group?: SidebarGroupId
}

/**
 * A sidebar page's right-click menu: open it beside this one, its settings,
 * and what Settings > Sidebar does to it (section, order, hide). Changing the
 * sidebar needs permission to edit settings.
 */
export function useSidebarPageMenu() {
  const { t } = useTranslation(['sidebar', 'settings'])
  const navigate = useNavigate()
  const { hasPermission } = usePermissions()
  const { toggleVisibility, changeGroup, moveNextTo } = useSidebarItemChanges()
  const canEdit = hasPermission('settings.edit')

  return useCallback(
    (page: SidebarMenuPage, siblings: { id: string }[]): ContextMenuContent => {
      const position = siblings.findIndex((s) => s.id === page.pageId)
      const above = siblings[position - 1]
      const below = siblings[position + 1]
      const currentGroup = groupOf({ id: page.pageId, group: page.group })
      const pageSettings = PAGE_SETTINGS[page.pageId]

      const items: ContextMenuItem[] = [
        {
          id: 'open-elsewhere',
          label: opensInNativeWindow(page)
            ? t('settings:sections.sidebar.openInWindow')
            : t('settings:sections.sidebar.openInNewTab'),
          icon: <SquareArrowOutUpRight strokeWidth={1.5} />,
          onSelect: () => openPageElsewhere(page),
          testId: 'sidebar-menu-open-elsewhere',
        },
      ]
      if (!canEdit) return { label: page.label, items }

      if (pageSettings) {
        items.push({
          id: 'page-settings',
          label: t('sidebar:contextMenu.pageSettings', {
            section: t(`settings:${pageSettings.labelKey}`),
          }),
          icon: <Settings strokeWidth={1.5} />,
          onSelect: () => navigate({ to: pageSettings.to }),
          testId: 'sidebar-menu-page-settings',
        })
      }
      if (isGroupable(page.pageId)) {
        items.push({
          id: 'move-to-group',
          label: t('sidebar:contextMenu.moveToGroup'),
          icon: <FolderInput strokeWidth={1.5} />,
          separatorBefore: true,
          submenu: SIDEBAR_GROUPS.map((group) => ({
            id: `group-${group}`,
            label: t(`sidebar:groups.${group}`),
            checked: group === currentGroup,
            onSelect: () => changeGroup(page.pageId, group),
            testId: `sidebar-menu-group-${group}`,
          })),
          testId: 'sidebar-menu-move-to-group',
        })
      }
      items.push(
        {
          id: 'move-up',
          label: t('sidebar:contextMenu.moveUp'),
          icon: <ArrowUp strokeWidth={1.5} />,
          disabled: !above,
          onSelect: () => above && moveNextTo(page.pageId, above.id, 'before'),
          separatorBefore: !isGroupable(page.pageId),
          testId: 'sidebar-menu-move-up',
        },
        {
          id: 'move-down',
          label: t('sidebar:contextMenu.moveDown'),
          icon: <ArrowDown strokeWidth={1.5} />,
          disabled: !below,
          onSelect: () => below && moveNextTo(page.pageId, below.id, 'after'),
          testId: 'sidebar-menu-move-down',
        },
        {
          id: 'hide',
          label: t('sidebar:contextMenu.hide'),
          icon: <EyeOff strokeWidth={1.5} />,
          onSelect: () => toggleVisibility(page.pageId),
          testId: 'sidebar-menu-hide',
        },
        {
          id: 'customize',
          label: t('sidebar:contextMenu.customize'),
          icon: <PanelLeft strokeWidth={1.5} />,
          onSelect: () => navigate({ to: '/settings/sidebar' }),
          separatorBefore: true,
          testId: 'sidebar-menu-customize',
        },
      )
      return { label: page.label, items }
    },
    [t, navigate, canEdit, toggleVisibility, changeGroup, moveNextTo],
  )
}
