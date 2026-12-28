import { useIsPhone } from '~/hooks/useIsPhone'
import { NoteDot } from './NoteDot'
import type { NoteDots } from '../hooks/useNoteDots'
import type { RecordingNote } from '../types'
import { groupNotes } from '../utils/groupNotes'

interface TimedNoteDotsProps {
  notes: RecordingNote[]
  durationMs: number
  /** The whole timeline's width, in px. */
  width: number
  dots: NoteDots
  className: string
}

/** Dots closer than this share one: nearer, a press on one would reach the other. */
const APART_PX = 16
const APART_PHONE_PX = 26

/** The dots of the notes at a moment, along the ruler or a lane; a whole recording's note has none here. */
export function TimedNoteDots({
  notes,
  durationMs,
  width,
  dots,
  className,
}: TimedNoteDotsProps) {
  const apart = useIsPhone() ? APART_PHONE_PX : APART_PX
  const timed = notes.filter(({ atMs }) => atMs !== null)
  const groups = groupNotes(timed, (apart * durationMs) / Math.max(1, width))
  return groups.map((group) => {
    const at = ((group[0]?.atMs ?? 0) / durationMs) * 100
    return (
      <NoteDot
        key={group[0]?.id}
        notes={group}
        dots={dots}
        className={`absolute z-10 -translate-x-1/2 ${className}`}
        // Whole at both ends of the timeline.
        style={{ left: `clamp(7px, ${at}%, calc(100% - 7px))` }}
      />
    )
  })
}
