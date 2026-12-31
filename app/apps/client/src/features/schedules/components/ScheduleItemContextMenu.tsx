import {
  AlertTriangle,
  Edit,
  Music2,
  RefreshCw,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { isBlankScreen } from '../notes/utils/isBlankScreen'
import type { ScheduleItem } from '../types'

interface ContextMenuPosition {
  x: number
  y: number
}

interface ScheduleItemContextMenuProps {
  item: ScheduleItem
  position: ContextMenuPosition
  onClose: () => void
  /** None: no Edit (a song for who may not edit songs). */
  onEdit?: (item: ScheduleItem) => void
  onDelete: (item: ScheduleItem) => void
  onChangeSong?: (item: ScheduleItem) => void
  onEditKeyLine?: (item: ScheduleItem) => void
  /** Its note; none on a blank screen, whose text Edit opens. */
  onEditNote?: (item: ScheduleItem) => void
  /** Each action proposes the change instead (Worship team). */
  proposing?: boolean
}

export function ScheduleItemContextMenu({
  item,
  position,
  onClose,
  onEdit,
  onDelete,
  onChangeSong,
  onEditKeyLine,
  onEditNote,
  proposing = false,
}: ScheduleItemContextMenuProps) {
  const { t } = useTranslation('schedules')
  const label = (key: string) =>
    t(proposing ? `contextMenu.propose.${key}` : `contextMenu.${key}`)
  const menuRef = useRef<HTMLDivElement>(null)

  // Check if item has missing content
  const hasMissingContent =
    (item.itemType === 'song' && item.slides.length === 0) ||
    (item.itemType === 'bible_passage' &&
      item.biblePassageVerses.length === 0) ||
    (item.itemType === 'slide' &&
      item.slideType === 'versete_tineri' &&
      item.verseteTineriEntries.length === 0)

  // Close on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])
  useCloseOnEscape(true, onClose)

  // Adjust position if menu would go off screen
  useEffect(() => {
    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect()
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight

      if (rect.right > viewportWidth) {
        menuRef.current.style.left = `${position.x - rect.width}px`
      }
      if (rect.bottom > viewportHeight) {
        menuRef.current.style.top = `${position.y - rect.height}px`
      }
    }
  }, [position])

  const handleEdit = () => {
    onEdit?.(item)
    onClose()
  }

  const handleDelete = () => {
    onDelete(item)
    onClose()
  }

  const handleChangeSong = () => {
    if (item.itemType === 'song' && onChangeSong) {
      onChangeSong(item)
      onClose()
    }
  }

  const handleEditKeyLine = () => {
    if (item.itemType === 'song' && onEditKeyLine) {
      onEditKeyLine(item)
      onClose()
    }
  }

  return (
    <div
      ref={menuRef}
      className="fixed z-50 min-w-[180px] py-1 bg-panel rounded-lg shadow-lg border border-line"
      style={{ left: position.x, top: position.y }}
    >
      {/* Warning section for missing content */}
      {hasMissingContent && (
        <div className="px-3 py-2 border-b border-line">
          <div className="flex items-center gap-2 text-warning">
            <AlertTriangle size={14} strokeWidth={1.75} />
            <span className="text-xs font-medium">
              {t('contextMenu.missingContent')}
            </span>
          </div>
        </div>
      )}

      {/* Edit option */}
      {onEdit && (
        <button
          type="button"
          onClick={handleEdit}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-fg-body hover:bg-hover transition-colors"
        >
          <Edit size={14} strokeWidth={1.75} />
          {t('contextMenu.edit')}
        </button>
      )}

      {/* Change song option - available for all songs */}
      {item.itemType === 'song' && onChangeSong && (
        <button
          type="button"
          onClick={handleChangeSong}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-fg-body hover:bg-hover transition-colors"
        >
          <RefreshCw size={14} strokeWidth={1.75} />
          {label('changeSong')}
        </button>
      )}

      {/* Edit key line option - for songs only */}
      {item.itemType === 'song' && onEditKeyLine && (
        <button
          type="button"
          onClick={handleEditKeyLine}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-fg-body hover:bg-hover transition-colors"
        >
          <Music2 size={14} strokeWidth={1.75} />
          {label('editKeyLine')}
        </button>
      )}

      {onEditNote && !isBlankScreen(item) && (
        <button
          type="button"
          onClick={() => {
            onEditNote(item)
            onClose()
          }}
          data-testid="schedule-item-menu-note"
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-fg-body hover:bg-hover transition-colors"
        >
          <StickyNote size={14} strokeWidth={1.75} />
          {t(item.note ? 'contextMenu.editNote' : 'contextMenu.addNote')}
        </button>
      )}

      {/* Delete option */}
      <button
        type="button"
        onClick={handleDelete}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-danger hover:bg-danger-tint transition-colors"
      >
        <Trash2 size={14} strokeWidth={1.75} />
        {label('delete')}
      </button>
    </div>
  )
}
