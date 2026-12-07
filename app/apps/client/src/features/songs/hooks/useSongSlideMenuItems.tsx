import { MonitorPlay, Pencil } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import type { ContextMenuItem } from '~/ui/menu'
import { useSlidePermissions } from './useSlidePermissions'

interface SongSlideMenuActions {
  onPresent?: () => void
  /** Absent where the slide cannot be edited on its own yet. */
  onEdit?: () => void
  /**
   * Rows that change the song, added after Edit and only for those who may
   * edit songs, e.g. the filmstrip's Duplicate and Delete.
   */
  editItems?: ContextMenuItem[]
}

/**
 * The rows every song slide's menu starts with: show it, for those who run the
 * presentation, then edit it, for those who may edit songs.
 */
export function useSongSlideMenuItems() {
  const { t } = useTranslation('songs')
  const { canPresent, canEdit } = useSlidePermissions()

  return useCallback(
    ({ onPresent, onEdit, editItems = [] }: SongSlideMenuActions) => {
      const items: ContextMenuItem[] = []
      if (onPresent && canPresent) {
        items.push({
          id: 'present',
          label: t('slideMenu.present'),
          icon: <MonitorPlay strokeWidth={1.5} />,
          onSelect: onPresent,
          testId: 'slide-menu-present',
        })
      }
      if (!canEdit) return items
      if (onEdit) {
        items.push({
          id: 'edit',
          label: t('slideMenu.edit'),
          icon: <Pencil strokeWidth={1.5} />,
          onSelect: onEdit,
          testId: 'slide-menu-edit',
        })
      }
      return [...items, ...editItems]
    },
    [t, canPresent, canEdit],
  )
}
