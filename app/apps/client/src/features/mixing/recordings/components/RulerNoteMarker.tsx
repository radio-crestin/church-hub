import { useTranslation } from 'react-i18next'

import { Tooltip } from '~/ui/tooltip'
import { useInfo } from '../../hooks/useInfoLine'
import type { RecordingNote } from '../types'
import { formatDuration } from '../utils/formatDuration'

interface RulerNoteMarkerProps {
  note: RecordingNote
  /** Where it sits, in % of the ruler. */
  left: number
  onSeek: (ms: number) => void
}

/** A note on the ruler: a small grey flag on its bottom edge, under the times; clicking it moves the playhead there. */
export function RulerNoteMarker({ note, left, onSeek }: RulerNoteMarkerProps) {
  const { t } = useTranslation('mixing')
  const at = note.atMs ?? 0
  const text = `${formatDuration(at)} · ${note.text}`
  const info = useInfo(t('recordings.info.note', { note: text }))
  return (
    <span className="absolute bottom-0 z-10" style={{ left: `${left}%` }}>
      <Tooltip content={text}>
        <button
          type="button"
          aria-label={t('recordings.notes.goToNote', { note: text })}
          {...info}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onSeek(at)}
          className="relative -ml-1 block h-2.5 w-2 rounded-t-sm bg-fg-label outline-none after:absolute after:-inset-2 focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:after:-inset-x-4 [@media(pointer:coarse)]:after:-inset-y-3"
        />
      </Tooltip>
    </span>
  )
}
