import { useTranslation } from 'react-i18next'

import { Tooltip } from '~/ui/tooltip'
import { useInfo } from '../../hooks/useInfoLine'
import type { RecordingNote } from '../types'
import { formatDuration } from '../utils/formatDuration'
import { noteLine } from '../utils/noteLine'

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
  const { t } = useTranslation('mixing')
  const at = note.atMs ?? 0
  const text = `${formatDuration(at)} · ${noteLine(note, t)}`
  const info = useInfo(t('recordings.info.note', { note: text }))
  return (
    <span
      className="absolute inset-y-0 z-10 w-px bg-fg-label"
      style={{ left: `${(at / Math.max(1, durationMs)) * 100}%` }}
    >
      <Tooltip content={text}>
        <button
          type="button"
          aria-label={t('recordings.notes.goToNote', { note: text })}
          {...info}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onSeek(at)}
          className="relative block h-2.5 w-2 rounded-br-sm bg-fg-label outline-none after:absolute after:-inset-2 focus-visible:ring-1 focus-visible:ring-focus max-md:after:-inset-x-[18px] max-md:after:top-0 max-md:after:-bottom-[34px]"
        />
      </Tooltip>
    </span>
  )
}
