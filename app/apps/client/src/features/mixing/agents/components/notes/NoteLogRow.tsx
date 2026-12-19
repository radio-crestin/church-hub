import { StickyNote } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MixState } from '../../../types'
import { formatClock } from '../../../utils/formatClock'
import { parseStripKey } from '../../../utils/parseStripKey'
import { targetLabel } from '../../../utils/targetLabel'
import type { SoundNote } from '../../noteTypes'
import { noteMeta } from '../../utils/noteMeta'

interface NoteLogRowProps {
  note: SoundNote
  mix: MixState | undefined
  /** It is on the selected strip: shown with the selection's grey fill. */
  selected: boolean
}

/** A sound note among the changes, at its moment: what was heard or wanted, on which strip, by whom. No Undo. */
export function NoteLogRow({ note, mix, selected }: NoteLogRowProps) {
  const { t, i18n } = useTranslation('mixing')
  const strip = parseStripKey(note.strip)
  return (
    <li
      data-testid={`mixing-note-log-${note.id}`}
      data-selected={selected || undefined}
      className="border-b border-line py-2 last:border-b-0"
    >
      <p className="truncate text-xs text-fg-hint">
        <span className="tabular-nums">
          {formatClock(note.at, i18n.language)}
        </span>
        {` · ${noteMeta(note, t)}`}
      </p>
      <div
        className={`-mx-1 mt-0.5 flex items-start gap-2 rounded-md px-1 py-1 ${selected ? 'bg-selected' : ''}`}
      >
        <StickyNote
          role="img"
          aria-label={t('agents.notes.one')}
          strokeWidth={1.75}
          className="mt-[3px] h-3.5 w-3.5 shrink-0 text-fg-label"
        />
        <p className="min-w-0 flex-1 break-words text-sm text-fg">
          {strip && (
            <span className="text-fg-label">
              {targetLabel(strip, mix, t)} ·{' '}
            </span>
          )}
          {note.text}
        </p>
      </div>
    </li>
  )
}
