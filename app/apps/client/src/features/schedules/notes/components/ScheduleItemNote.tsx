import { StickyNote } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ScheduleItem } from '../../types'
import { blankScreenText } from '../utils/blankScreenText'
import { isBlankScreen } from '../utils/isBlankScreen'

interface ScheduleItemNoteProps {
  item: ScheduleItem
  /** A tap opens it for editing; without it, it is only read. */
  onEdit?: (item: ScheduleItem) => void
  className?: string
}

/**
 * An entry's note, under it in the lists of those who run the presentation;
 * nothing when it has none. A blank screen shows what follows its first line,
 * which names it.
 */
export function ScheduleItemNote({
  item,
  onEdit,
  className = '',
}: ScheduleItemNoteProps) {
  const { t } = useTranslation('schedules')
  const note = isBlankScreen(item) ? blankScreenText(item.note).rest : item.note
  if (!note) return null

  const body = (
    <>
      <StickyNote
        size={14}
        strokeWidth={1.75}
        className="mt-0.5 shrink-0 text-fg-hint"
        aria-hidden
      />
      <span className="min-w-0 whitespace-pre-line break-words">{note}</span>
    </>
  )
  const look = `flex w-full items-start gap-2 text-left text-xs leading-5 text-fg-label ${className}`

  return onEdit ? (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onEdit(item)
      }}
      aria-label={t('notes.editOf', { note })}
      data-testid="schedule-item-note"
      className={`${look} rounded-md transition-colors hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus`}
    >
      {body}
    </button>
  ) : (
    <div data-testid="schedule-item-note" className={look}>
      {body}
    </div>
  )
}
