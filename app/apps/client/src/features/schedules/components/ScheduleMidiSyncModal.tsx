import { useMemo, useState } from 'react'

import { expandSongSlidesWithChoruses } from '~/features/songs/utils/expandSongSlides'
import { stripHtmlTags } from '~/features/songs/utils/stripHtmlTags'
import { VerseSyncDialog } from './VerseSyncDialog'
import { useScheduleItemMidi } from '../hooks/useScheduleItemMidi'
import { playScheduleItemMidi, stopScheduleItemMidi } from '../service'
import type { ScheduleItem, ScheduleItemMidi } from '../types'
import { midiVerseTimes } from '../utils/midiVerseTimes'

interface ScheduleMidiSyncModalProps {
  scheduleId: number
  item: ScheduleItem & { midi: ScheduleItemMidi }
  onClose: () => void
}

/** Syncs a song item's verses to its MIDI music, by ear. */
export function ScheduleMidiSyncModal({
  scheduleId,
  item,
  onClose,
}: ScheduleMidiSyncModalProps) {
  const { setVerseTimes } = useScheduleItemMidi(scheduleId, item.id)
  const verses = useMemo(
    () =>
      expandSongSlidesWithChoruses(item.slides).map((slide) => ({
        label: slide.label ?? '',
        text: stripHtmlTags(slide.content),
      })),
    [item.slides],
  )
  // Once, as it opens: a refetch meanwhile must not undo the taps.
  const [initialTimes] = useState(() => midiVerseTimes(item))

  return (
    <VerseSyncDialog
      songTitle={item.song?.title ?? ''}
      verses={verses}
      initialTimes={initialTimes}
      durationSeconds={item.midi.durationSeconds}
      play={(from) => playScheduleItemMidi(scheduleId, item.id, from)}
      stop={() => stopScheduleItemMidi(scheduleId, item.id)}
      onSave={(times) => setVerseTimes.mutateAsync(times)}
      onClose={onClose}
    />
  )
}
