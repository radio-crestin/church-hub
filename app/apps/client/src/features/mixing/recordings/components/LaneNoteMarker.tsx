import { Tooltip } from '~/ui/tooltip'
import type { RecordingNote } from '../types'
import { formatDuration } from '../utils/formatDuration'

interface LaneNoteMarkerProps {
  note: RecordingNote
  durationMs: number
  onSeek: (ms: number) => void
}

/** A note about one track at a moment, on its lane: a thin grey line with a flag; clicking it seeks there. */
export function LaneNoteMarker({
  note,
  durationMs,
  onSeek,
}: LaneNoteMarkerProps) {
  const at = note.atMs ?? 0
  return (
    <span
      className="absolute inset-y-0 z-10 w-px bg-fg-label"
      style={{ left: `${(at / Math.max(1, durationMs)) * 100}%` }}
    >
      <Tooltip content={`${formatDuration(at)} · ${note.text}`}>
        <button
          type="button"
          aria-label={`${formatDuration(at)} ${note.text}`}
          onClick={() => onSeek(at)}
          className="relative block h-2 w-2 rounded-br-sm bg-fg-label outline-none after:absolute after:-inset-2 focus-visible:ring-1 focus-visible:ring-focus"
        />
      </Tooltip>
    </span>
  )
}
