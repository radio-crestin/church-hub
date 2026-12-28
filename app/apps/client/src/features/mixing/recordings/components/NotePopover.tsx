import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { NoteAddField } from './NoteAddField'
import { TimelinePopover } from './TimelinePopover'
import type { RecordingTrack } from '../types'
import { formatDuration } from '../utils/formatDuration'

/** Where a note goes: its moment, its track (null: all), and where on the screen it was asked for. */
export interface NotePlace {
  atMs: number
  track: RecordingTrack | null
  point: { x: number; y: number }
}

interface NotePopoverProps {
  recordingId: string
  place: NotePlace
  onClose: () => void
}

/**
 * A note typed where the timeline was right-clicked. Enter adds it; a press
 * elsewhere keeps what was typed too, as a note being changed does; Escape
 * drops it.
 */
export function NotePopover({ recordingId, place, onClose }: NotePopoverProps) {
  const { t } = useTranslation('mixing')
  const panel = useRef<HTMLDivElement>(null)
  const { atMs, track, point } = place

  // Not by `autoFocus`, which leaves the field without the keys when its page is gone back to.
  useLayoutEffect(() => {
    panel.current?.querySelector('input')?.focus()
  }, [])

  const keepOrClose = () => {
    const form = panel.current?.querySelector('form')
    if (form?.querySelector('input')?.value.trim()) form.requestSubmit()
    else onClose()
  }

  return (
    <TimelinePopover
      panel={panel}
      point={point}
      label={t('recordings.notes.add')}
      testId="mixing-recordings-note-popover"
      onEscape={onClose}
      onPressOutside={keepOrClose}
    >
      <p className="flex gap-2 text-xs text-fg-hint">
        <span className="tabular-nums text-fg-label">
          {formatDuration(atMs)}
        </span>
        <span className="truncate">
          {track?.name ?? t('recordings.notes.allTracks')}
        </span>
      </p>
      <NoteAddField
        recordingId={recordingId}
        atMs={() => atMs}
        track={track?.index}
        placeholder={t('recordings.notes.write')}
        onAdded={onClose}
        testId="mixing-recordings-note-here"
      />
    </TimelinePopover>
  )
}
