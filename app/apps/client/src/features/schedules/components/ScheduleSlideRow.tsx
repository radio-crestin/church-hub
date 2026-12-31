import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Pencil, X as XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { stripHtmlTags } from '~/features/songs/utils/stripHtmlTags'
import { ScheduleItemTypeIcon } from './ScheduleItemTypeIcon'
import { ScheduleRowNumber } from './ScheduleRowNumber'
import { ScheduleSungToggle } from './ScheduleSungToggle'
import { scheduleRowClass } from './scheduleRowClass'
import { useMediaItemText } from '../media-items/hooks/useMediaItemText'
import { ScheduleItemNote } from '../notes/components/ScheduleItemNote'
import { useBlankScreenTitle } from '../notes/hooks/useBlankScreenTitle'
import { isBlankScreen } from '../notes/utils/isBlankScreen'
import type { ScheduleItem } from '../types'

interface ScheduleSlideRowProps {
  item: ScheduleItem
  /** The program is showing this slide right now. */
  isLive?: boolean
  /** Place in the program's running order, from 1. */
  position: number
  /** Drag-to-reorder, hidden while a search narrows the panel. */
  isSortable: boolean
  /** Scroll anchor, attached to the live row so the panel can follow along. */
  rowRef?: React.RefObject<HTMLDivElement | null>
  /** Projects this slide (its first entry, for Versete Tineri). */
  onPresent?: () => void
  /** Flips the done-marker — announcements and scenes get ticked off too. */
  onToggleSung?: () => void
  /** Opens the program page's slide editor for this item. */
  onEdit?: () => void
  /** Opens its note; without it, the note is only read. */
  onEditNote?: (item: ScheduleItem) => void
  /** Drops the slide from the program. */
  onRemove?: () => void
}

/**
 * The compact Programe row for a program's standalone slides — an
 * announcement, a Versete Tineri block, an OBS scene.
 *
 * They have no page of their own to open, so the row is a done-marker, an icon,
 * a label, and a click that puts the slide on screen.
 */
export function ScheduleSlideRow({
  item,
  isLive = false,
  position,
  isSortable,
  rowRef,
  onPresent,
  onToggleSung,
  onEdit,
  onEditNote,
  onRemove,
}: ScheduleSlideRowProps) {
  const { t } = useTranslation('schedules')
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: !isSortable })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(
      transform ? { ...transform, scaleX: 1, scaleY: 1 } : null,
    ),
    transition: isDragging ? 'none' : (transition ?? undefined),
    zIndex: isDragging ? 10 : undefined,
    position: isDragging ? 'relative' : undefined,
  }

  const mediaText = useMediaItemText(item)
  const blankTitle = useBlankScreenTitle()
  const { label, testId } = (() => {
    if (mediaText) {
      return {
        label: `${mediaText.title} · ${mediaText.detail}`,
        testId: `schedule-${item.itemType}-item`,
      }
    }
    if (item.slideType === 'versete_tineri') {
      return {
        label:
          item.verseteTineriEntries.length > 0
            ? item.verseteTineriEntries
                // The name is optional now, so a reading with nobody attached
                // shows just its reference rather than a dangling dash.
                .map((entry) =>
                  entry.personName.trim()
                    ? `${entry.personName} – ${entry.reference}`
                    : entry.reference,
                )
                .join(', ')
            : t('presenter.verseteTineri'),
        testId: 'schedule-versete-tineri-item',
      }
    }
    if (isBlankScreen(item)) {
      return { label: blankTitle(item), testId: 'schedule-blank-item' }
    }
    if (item.slideType === 'scene') {
      return {
        label:
          item.slideContent || item.obsSceneName || t('slideTemplates.scene'),
        testId: 'schedule-scene-item',
      }
    }
    return {
      label:
        stripHtmlTags(item.slideContent || '') || t('presenter.announcement'),
      testId: 'schedule-announcement-item',
    }
  })()

  return (
    <div
      ref={(node) => {
        setNodeRef(node)
        if (rowRef) rowRef.current = node
      }}
      style={style}
      data-testid={testId}
      className={`flex flex-wrap items-center gap-1 rounded-lg transition-colors ${scheduleRowClass({ isDragging, isLive })}`}
    >
      {isSortable ? (
        <div
          {...attributes}
          {...listeners}
          data-testid="schedule-slide-drag-handle"
          data-tooltip={t('panel.dragToReorder')}
          className="flex-shrink-0 p-1.5 cursor-grab active:cursor-grabbing rounded-l-lg hover:bg-hover"
        >
          <GripVertical size={14} className="text-fg-hint" strokeWidth={1.75} />
        </div>
      ) : (
        <span className="w-1.5" />
      )}
      {onToggleSung ? (
        <ScheduleSungToggle
          isSung={item.isSung}
          onToggle={onToggleSung}
          testId="schedule-slide-sung-toggle"
        />
      ) : null}
      <button
        type="button"
        onClick={onPresent}
        data-tooltip={t('panel.presentItem')}
        data-testid="schedule-slide-present"
        className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pl-1 pr-2 text-left"
      >
        <ScheduleRowNumber position={position} isLive={isLive} />
        <ScheduleItemTypeIcon item={item} size="sm" />
        <span className="min-w-0 flex-1 truncate text-sm text-fg">{label}</span>
      </button>

      {onEdit ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onEdit()
          }}
          className="flex-shrink-0 p-1.5 text-fg-hint hover:text-fg rounded hover:bg-hover transition-colors"
          aria-label={t('contextMenu.edit')}
          data-testid="schedule-slide-edit"
        >
          <Pencil size={14} strokeWidth={1.75} />
        </button>
      ) : null}

      {onRemove ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="flex-shrink-0 p-1.5 text-fg-hint hover:text-danger rounded-r-lg hover:bg-hover transition-colors"
          aria-label={t('panel.removeFromSchedule')}
          data-testid="schedule-slide-remove"
        >
          <XIcon size={14} strokeWidth={1.75} />
        </button>
      ) : null}

      <ScheduleItemNote
        item={item}
        onEdit={onEditNote}
        className="px-2.5 pb-1.5"
      />
    </div>
  )
}
