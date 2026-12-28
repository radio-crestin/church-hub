import { Flag, StickyNote } from 'lucide-react'
import { type RefObject, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type ContextMenuItem, type MenuPoint, useContextMenu } from '~/ui/menu'
import type { AddMarker } from './useAddMarker'
import { type NotePlace, NotePopover } from '../components/NotePopover'
import type { Recording, RecordingTrack } from '../types'
import { formatDuration } from '../utils/formatDuration'
import { timeAtX } from '../utils/timeAtX'

interface NoteMenuOptions {
  recording: Recording
  durationMs: number
  /** An element as wide as the timeline. */
  area: RefObject<HTMLElement | null>
  /** Where the playhead is: a menu opened from the keyboard is about that moment. */
  positionAt: (now: number) => number
  marker: AddMarker
  canEdit: boolean
}

const icon = (Icon: typeof Flag) => (
  <Icon strokeWidth={1.75} className="h-3.5 w-3.5" />
)

/**
 * The timeline's right-click menu (a long press, the Menu key on the ruler):
 * a note or a marker at the moment under the pointer, on a lane also a note
 * about that track. A note is then typed in a small popover right there.
 */
export function useNoteMenu({
  recording,
  durationMs,
  area,
  positionAt,
  marker,
  canEdit,
}: NoteMenuOptions) {
  const { t } = useTranslation('mixing')
  const menu = useContextMenu('mixing-recordings-note-menu')
  const [place, setPlace] = useState<NotePlace | null>(null)

  const content =
    (track: RecordingTrack | null) => (point: MenuPoint, pointer: boolean) => {
      const atMs =
        pointer && area.current
          ? timeAtX(point.x, area.current, durationMs)
          : Math.round(positionAt(performance.now()))
      const time = formatDuration(atMs)
      const about = (of: RecordingTrack | null) => () =>
        setPlace({ atMs, track: of, point })
      const items: ContextMenuItem[] = [
        {
          id: 'note',
          label: t('recordings.notes.addAt', { time }),
          icon: icon(StickyNote),
          onSelect: about(null),
          testId: 'mixing-recordings-note-menu-note',
        },
        ...(track
          ? [
              {
                id: 'track-note',
                label: t('recordings.notes.addOnTrack', { name: track.name }),
                icon: icon(StickyNote),
                onSelect: about(track),
                testId: 'mixing-recordings-note-menu-track-note',
              },
            ]
          : []),
        {
          id: 'marker',
          label: t('recordings.notes.markerAt', { time }),
          icon: icon(Flag),
          onSelect: () => marker.add(atMs),
          disabled: marker.isPending,
          testId: 'mixing-recordings-note-menu-marker',
        },
      ]
      return {
        items: canEdit ? items : [],
        label: t('recordings.notes.menu', { time }),
      }
    }
  const triggerProps = (track: RecordingTrack | null) =>
    menu.triggerProps(content(track))
  /** Under a button, about the playhead's moment. */
  const openUnder = (button: HTMLElement) => {
    const { left, bottom } = button.getBoundingClientRect()
    menu.openFor(button, content(null)({ x: left, y: bottom }, false))
  }

  const element = (
    <>
      {menu.element}
      {place && (
        <NotePopover
          recordingId={recording.id}
          place={place}
          onClose={() => setPlace(null)}
        />
      )}
    </>
  )
  return { triggerProps, openUnder, element }
}

export type NoteMenu = ReturnType<typeof useNoteMenu>
export type NoteMenuTrigger = ReturnType<NoteMenu['triggerProps']>
