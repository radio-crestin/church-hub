import { Tooltip } from '~/ui/tooltip'
import type { RecordingNote } from '../types'
import { formatDuration } from '../utils/formatDuration'

interface RulerNoteMarkerProps {
  note: RecordingNote
  /** Where it sits, in % of the ruler. */
  left: number
  onSeek: (ms: number) => void
}

/** A note on the ruler: a small grey flag; clicking it moves the playhead there. */
export function RulerNoteMarker({ note, left, onSeek }: RulerNoteMarkerProps) {
  const at = note.atMs ?? 0
  return (
    <span className="absolute top-0 z-10" style={{ left: `${left}%` }}>
      <Tooltip content={`${formatDuration(at)} · ${note.text}`}>
        <button
          type="button"
          aria-label={`${formatDuration(at)} ${note.text}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onSeek(at)}
          className="relative -ml-1 block h-2.5 w-2 rounded-b-sm bg-fg-label outline-none after:absolute after:-inset-2 focus-visible:ring-1 focus-visible:ring-focus"
        />
      </Tooltip>
    </span>
  )
}
