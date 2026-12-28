import { useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { createPagePortal } from '~/features/kept-pages'
import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useIsPhone } from '~/hooks/useIsPhone'
import { NoteAddField } from './NoteAddField'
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

const WIDTH = 320
const HEIGHT = 96
const GAP = 8

/**
 * A note typed where the timeline was right-clicked. Enter adds it; a press
 * elsewhere keeps what was typed too, as a note edited in the list does;
 * Escape drops it.
 */
export function NotePopover({ recordingId, place, onClose }: NotePopoverProps) {
  const { t } = useTranslation('mixing')
  const panel = useRef<HTMLDivElement>(null)
  const isPhone = useIsPhone()
  const { atMs, track, point } = place
  useCloseOnEscape(true, onClose)

  // Not by `autoFocus`, which leaves the field without the keys when its page is gone back to.
  useLayoutEffect(() => {
    panel.current?.querySelector('input')?.focus()
  }, [])

  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      if (panel.current?.contains(event.target as Node)) return
      const form = panel.current?.querySelector('form')
      if (form?.querySelector('input')?.value.trim()) form.requestSubmit()
      else onClose()
    }
    document.addEventListener('pointerdown', onPress, true)
    return () => document.removeEventListener('pointerdown', onPress, true)
  }, [onClose])

  const width = Math.min(WIDTH, window.innerWidth - GAP * 2)
  const lowest = window.innerHeight - HEIGHT - GAP
  return createPagePortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={t('recordings.notes.add')}
      data-testid="mixing-recordings-note-popover"
      className="fixed z-[60] flex flex-col gap-2 rounded-[10px] border border-line bg-panel p-3 shadow-popover"
      style={{
        width,
        left: Math.max(GAP, Math.min(point.x, window.innerWidth - width - GAP)),
        // On a phone the keyboard takes the lower half of the screen.
        top: Math.min(point.y, isPhone ? window.innerHeight * 0.4 : lowest),
      }}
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
    </div>,
    document.body,
  )
}
