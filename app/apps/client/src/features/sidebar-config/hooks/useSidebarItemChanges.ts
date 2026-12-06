import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useSidebarConfig } from './useSidebarConfig'
import type { SidebarGroupId, SidebarMenuItem } from '../types'

/**
 * The per-page changes Settings > Sidebar makes, shared with the sidebar's own
 * right-click menu: show or hide a page, move it to another section, or move
 * it next to another page. Each saves the whole configuration and says so.
 */
export function useSidebarItemChanges() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { config, updateConfig } = useSidebarConfig()
  const { mutate } = updateConfig

  const save = useCallback(
    (items: SidebarMenuItem[]) => {
      if (!config) return
      mutate(
        { ...config, items },
        {
          onSuccess: () =>
            showToast(t('sections.sidebar.toast.saved'), 'success'),
          onError: () => showToast(t('sections.sidebar.toast.error'), 'error'),
        },
      )
    },
    [config, mutate, showToast, t],
  )

  const toggleVisibility = useCallback(
    (itemId: string) =>
      config &&
      save(
        config.items.map((item) =>
          item.id === itemId ? { ...item, isVisible: !item.isVisible } : item,
        ),
      ),
    [config, save],
  )

  const changeGroup = useCallback(
    (itemId: string, group: SidebarGroupId) =>
      config &&
      save(
        config.items.map((item) =>
          item.id === itemId ? { ...item, group } : item,
        ),
      ),
    [config, save],
  )

  /** Puts a page right before or after another one, renumbering the order. */
  const moveNextTo = useCallback(
    (itemId: string, neighbourId: string, side: 'before' | 'after') => {
      if (!config) return
      const sorted = [...config.items].sort((a, b) => a.order - b.order)
      const moving = sorted.find((item) => item.id === itemId)
      const rest = sorted.filter((item) => item.id !== itemId)
      const at = rest.findIndex((item) => item.id === neighbourId)
      if (!moving || at === -1) return
      rest.splice(side === 'before' ? at : at + 1, 0, moving)
      save(rest.map((item, order) => ({ ...item, order })))
    },
    [config, save],
  )

  return { toggleVisibility, changeGroup, moveNextTo }
}
