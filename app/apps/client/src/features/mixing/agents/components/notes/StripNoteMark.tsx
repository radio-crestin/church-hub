import { StickyNote } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useStripNotes } from '../../hooks/useStripNotes'

interface StripNoteMarkProps {
  /** The strip's key (`channel:3`). */
  stripKey: string
}

/** On a strip: a small note mark with how many sound notes it has; nothing when it has none. */
export function StripNoteMark({ stripKey }: StripNoteMarkProps) {
  const { t } = useTranslation('mixing')
  const count = useStripNotes(stripKey).length
  if (count === 0) return null
  return (
    <span
      role="img"
      aria-label={t('agents.notes.mark', { count })}
      data-tooltip={t('agents.notes.mark', { count })}
      data-testid={`mixing-note-mark-${stripKey}`}
      className="flex shrink-0 items-center gap-0.5 text-[11px] tabular-nums text-fg-hint"
    >
      <StickyNote aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
      {count}
    </span>
  )
}
