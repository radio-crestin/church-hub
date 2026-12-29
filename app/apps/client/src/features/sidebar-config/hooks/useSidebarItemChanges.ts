import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useSidebarConfig } from './useSidebarConfig'
import type { SidebarConfiguration, SidebarGroupId } from '../types'
import { keepMixingPlace } from '../utils/mixingPlace'
import { withAlwaysInWindow } from '../utils/withAlwaysInWindow'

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
    (changes: Partial<SidebarConfiguration>) => {
      if (!config) return
      mutate(
        { ...config, ...changes },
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
      save({
        items: config.items.map((item) =>
          item.id === itemId ? { ...item, isVisible: !item.isVisible } : item,
        ),
      }),
    [config, save],
  )

  const changeGroup = useCallback(
    (itemId: string, group: SidebarGroupId) =>
      config &&
      save({
        items: config.items.map((item) =>
          item.id === itemId ? { ...item, group } : item,
        ),
      }),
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
      const items = rest.map((item, order) => ({ ...item, order }))
      save({ items: keepMixingPlace(items, itemId) })
    },
    [config, save],
  )

  /**
   * Makes a click on the page open (or focus) its own window, or follow the
   * link again. Turning it on also allows the page a window of its own. A row
   * with no item in the list (Settings, one of Mixer's tabs) is remembered beside it.
   */
  const setAlwaysInWindow = useCallback(
    (itemId: string, on: boolean) => {
      if (!config) return
      if (config.items.some((item) => item.id === itemId)) {
        save({
          items: config.items.map((item) =>
            item.id === itemId ? withAlwaysInWindow(item, on) : item,
          ),
        })
        return
      }
      const others = (config.alwaysInWindow ?? []).filter((id) => id !== itemId)
      save({ alwaysInWindow: on ? [...others, itemId] : others })
    },
    [config, save],
  )

  return { toggleVisibility, changeGroup, moveNextTo, setAlwaysInWindow }
}
