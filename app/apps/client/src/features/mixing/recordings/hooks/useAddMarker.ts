import { useTranslation } from 'react-i18next'

import { useRecordingAction } from './useRecordingAction'
import type { Recording } from '../types'
import { nextMarkerText } from '../utils/nextMarkerText'

/** Puts a marker on a recording, at a moment of it: a note with a name of its own ("Marker 2"), so nothing has to be typed. */
export function useAddMarker({ id, notes }: Recording) {
  const { t } = useTranslation('mixing')
  const { mutate, isPending, error } =
    useRecordingAction<object>('recording_note_add')
  const add = (atMs: number) =>
    mutate({
      recordingId: id,
      text: nextMarkerText(notes, t),
      atMs: Math.round(atMs),
      by: 'user',
    })
  return { add, isPending, error }
}

export type AddMarker = ReturnType<typeof useAddMarker>
