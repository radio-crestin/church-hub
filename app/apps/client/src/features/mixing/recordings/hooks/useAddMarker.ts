import { useTranslation } from 'react-i18next'

import { useNoteAdd } from './useNoteAdd'
import type { Recording } from '../types'
import { nextMarkerText } from '../utils/nextMarkerText'

/** Puts a marker on a recording, at a moment of it: a note with a name of its own ("Marker 2"), so nothing has to be typed. */
export function useAddMarker({ id, notes }: Recording) {
  const { t } = useTranslation('mixing')
  const { add: addNote, isPending, error } = useNoteAdd()
  const add = (atMs: number) =>
    addNote({
      recordingId: id,
      text: nextMarkerText(notes, t),
      atMs: Math.round(atMs),
    })
  return { add, isPending, error }
}

export type AddMarker = ReturnType<typeof useAddMarker>
