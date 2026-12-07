import { MonitorPlay, Pencil } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import type { ContextMenuItem } from '~/ui/menu'

interface SongSlideMenuActions {
  onPresent?: () => void
  /** Absent where the slide cannot be edited on its own yet. */
  onEdit?: () => void
  /** Rows the list adds after these, e.g. the filmstrip's Duplicate and Delete. */
  extraItems?: ContextMenuItem[]
}

/** The rows every song slide's menu starts with: show it, then edit it. */
export function useSongSlideMenuItems() {
  const { t } = useTranslation('songs')

  return useCallback(
    ({ onPresent, onEdit, extraItems = [] }: SongSlideMenuActions) => {
      const items: ContextMenuItem[] = []
      if (onPresent) {
        items.push({
          id: 'present',
          label: t('slideMenu.present'),
          icon: <MonitorPlay strokeWidth={1.5} />,
          onSelect: onPresent,
          testId: 'slide-menu-present',
        })
      }
      if (onEdit) {
        items.push({
          id: 'edit',
          label: t('slideMenu.edit'),
          icon: <Pencil strokeWidth={1.5} />,
          onSelect: onEdit,
          testId: 'slide-menu-edit',
        })
      }
      return [...items, ...extraItems]
    },
    [t],
  )
}
