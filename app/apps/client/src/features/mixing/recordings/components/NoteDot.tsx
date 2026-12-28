import { useTranslation } from 'react-i18next'

import type { NoteDots } from '../hooks/useNoteDots'
import type { RecordingNote } from '../types'
import { noteFacts } from '../utils/noteFacts'
import { noteLine } from '../utils/noteLine'

interface NoteDotProps {
  /** One note, or those too close together for a dot each. */
  notes: RecordingNote[]
  dots: NoteDots
  className?: string
  style?: React.CSSProperties
}

/** The tooltip lists this many notes; a press on the dot shows them all. */
const LISTED = 5

/** A note on the timeline: a dot whose tooltip says it; a press opens it, to change or delete it or to go there. */
export function NoteDot({ notes, dots, className = '', style }: NoteDotProps) {
  const { t } = useTranslation('mixing')
  const said = notes.slice(0, LISTED).map((note) => {
    const { time, track, author } = noteFacts(note, dots.tracks, t)
    return `${noteLine(note, t)}\n${time} · ${track} · ${author}`
  })
  if (notes.length > LISTED) {
    said.push(t('recordings.notes.more', { count: notes.length - LISTED }))
  }
  const [first] = notes
  if (!first) return null
  const { time } = noteFacts(first, dots.tracks, t)
  return (
    <button
      type="button"
      aria-label={
        notes.length > 1
          ? t('recordings.notes.several', { count: notes.length, time })
          : t('recordings.notes.one', {
              note: `${time} · ${noteLine(first, t)}`,
            })
      }
      aria-haspopup="dialog"
      aria-expanded={dots.isOpen(notes)}
      data-tooltip={said.join('\n\n')}
      data-note-dot
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        // Not a click on the lane, which moves the playhead.
        event.stopPropagation()
        dots.toggle(notes, event.currentTarget)
      }}
      style={style}
      className={`h-2 w-2 cursor-pointer rounded-full bg-fg outline-none ring-2 ring-panel after:absolute after:-inset-2 hover:scale-125 focus-visible:ring-focus aria-expanded:bg-primary max-md:h-2.5 max-md:w-2.5 ${className}`}
    />
  )
}
