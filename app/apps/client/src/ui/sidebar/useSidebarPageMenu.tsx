import { useNavigate } from '@tanstack/react-router'
import {
  AppWindow,
  ArrowDown,
  ArrowUp,
  EyeOff,
  FolderInput,
  PanelLeft,
  Settings,
} from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import {
  useSidebarConfig,
  useSidebarItemChanges,
} from '~/features/sidebar-config'
import type { SidebarGroupId } from '~/features/sidebar-config/types'
import {
  groupOf,
  isArrangeable,
  SIDEBAR_GROUPS,
} from '~/features/sidebar-config/utils/sidebarGroups'
import { usePermissions } from '~/provider/permissions-provider'
import type { ContextMenuContent, ContextMenuItem } from '~/ui/menu'
import { canOpenPageWindows } from './canOpenPageWindows'
import type { SidebarPageTarget } from './openPageElsewhere'
import { useOpenPageInWindow } from './useOpenPageInWindow'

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
 * A sidebar row's right-click menu: open it in a new window (now, or on
 * every click), its settings, and what Settings > Sidebar does to it
 * (section, order, hide). Changing the sidebar needs permission to edit
 * settings; a row the sidebar can't arrange (Settings, a page's subpage) has
 * no section, order or hide. A phone has no windows, so it gets no window rows.
 */
export function useSidebarPageMenu() {
  const { t } = useTranslation(['sidebar', 'settings'])
  const navigate = useNavigate()
  const { hasPermission } = usePermissions()
  const { config } = useSidebarConfig()
  const { toggleVisibility, changeGroup, moveNextTo, setAlwaysInWindow } =
    useSidebarItemChanges()
  const openInWindow = useOpenPageInWindow()
  const canEdit = hasPermission('settings.edit')

  const windowItems = useCallback(
    (page: SidebarMenuPage): ContextMenuItem[] => {
      if (!canOpenPageWindows()) return []
      const alwaysInWindow = !!page.nativeWindowSettings?.forceNativeWindow
      const items: ContextMenuItem[] = [
        {
          id: 'open-in-window',
          label: t('sidebar:contextMenu.openInNewWindow'),
          icon: <AppWindow strokeWidth={1.5} />,
          onSelect: () => void openInWindow(page),
          testId: 'sidebar-menu-open-in-window',
        },
      ]
      if (canEdit) {
        items.push({
          id: 'always-in-window',
          label: t('sidebar:contextMenu.alwaysInNewWindow'),
          checked: alwaysInWindow,
          toggle: true,
          onSelect: () => setAlwaysInWindow(page.pageId, !alwaysInWindow),
          testId: 'sidebar-menu-always-in-window',
        })
      }
      return items
    },
    [t, canEdit, openInWindow, setAlwaysInWindow],
  )

  return useCallback(
    (
      page: SidebarMenuPage,
      /** The pages of its section, which it moves among; none for a subpage. */
      groupPages: { id: string }[] = [],
    ): ContextMenuContent => {
      // Up and down step over Settings, which stays below Mixing.
      const siblings = groupPages.filter(({ id }) => isArrangeable(id))
      const position = siblings.findIndex((s) => s.id === page.pageId)
      const above = siblings[position - 1]
      const below = siblings[position + 1]
      const currentGroup = groupOf({ id: page.pageId, group: page.group })
      const pageSettings = PAGE_SETTINGS[page.pageId]

      const arrangeable =
        isArrangeable(page.pageId) &&
        !!config?.items.some((i) => i.id === page.pageId)
      const items = windowItems(page)
      if (!canEdit) return { label: page.label, items }

      if (arrangeable) {
        if (pageSettings) {
          items.push({
            id: 'page-settings',
            label: t('sidebar:contextMenu.pageSettings', {
              section: t(`settings:${pageSettings.labelKey}`),
            }),
            icon: <Settings strokeWidth={1.5} />,
            onSelect: () => navigate({ to: pageSettings.to }),
            separatorBefore: items.length > 0,
            testId: 'sidebar-menu-page-settings',
          })
        }
        items.push({
          id: 'move-to-group',
          label: t('sidebar:contextMenu.moveToGroup'),
          icon: <FolderInput strokeWidth={1.5} />,
          separatorBefore: items.length > 0,
          submenu: SIDEBAR_GROUPS.map((group) => ({
            id: `group-${group}`,
            label: t(`sidebar:groups.${group}`),
            checked: group === currentGroup,
            onSelect: () => changeGroup(page.pageId, group),
            testId: `sidebar-menu-group-${group}`,
          })),
          testId: 'sidebar-menu-move-to-group',
        })
        items.push(
          {
            id: 'move-up',
            label: t('sidebar:contextMenu.moveUp'),
            icon: <ArrowUp strokeWidth={1.5} />,
            disabled: !above,
            onSelect: () =>
              above && moveNextTo(page.pageId, above.id, 'before'),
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
        )
      }
      items.push({
        id: 'customize',
        label: t('sidebar:contextMenu.customize'),
        icon: <PanelLeft strokeWidth={1.5} />,
        onSelect: () => navigate({ to: '/settings/sidebar' }),
        separatorBefore: items.length > 0,
        testId: 'sidebar-menu-customize',
      })
      return { label: page.label, items }
    },
    [
      t,
      navigate,
      canEdit,
      config,
      windowItems,
      toggleVisibility,
      changeGroup,
      moveNextTo,
    ],
  )
}
