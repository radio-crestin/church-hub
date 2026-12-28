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
/** From both ends of the timeline, so a dot is whole there. */
const EDGE_PX = 7

/** The dots of the notes at a moment, along the ruler or a lane; a whole recording's note has none here, and one past the end is at the end. */
export function TimedNoteDots({
  notes,
  durationMs,
  width,
  dots,
  className,
}: TimedNoteDotsProps) {
  const apart = useIsPhone() ? APART_PHONE_PX : APART_PX
  const xOf = ({ atMs }: RecordingNote) =>
    Math.max(
      EDGE_PX,
      Math.min(width - EDGE_PX, ((atMs ?? 0) / durationMs) * width),
    )
  const timed = notes.filter(({ atMs }) => atMs !== null)
  return groupNotes(timed, xOf, apart).map((group) => (
    <NoteDot
      key={group.notes[0]?.id}
      notes={group.notes}
      dots={dots}
      className={`absolute z-10 -translate-x-1/2 ${className}`}
      style={{ left: group.x }}
    />
  ))
}
