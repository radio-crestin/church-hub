import { useState } from 'react'

import { useRecordingAction } from './useRecordingAction'

interface NewNote {
  recordingId: string
  text: string
  /** Where it goes; left out: the current moment of the recording or playback. */
  atMs?: number
  /** The track it is about; left out: all tracks. */
  track?: number
}

/**
 * Adds a note, as the operator's own words. How it went is kept here: a
 * mutation says nothing more to a page left while it was saving, whose field
 * would come back stuck.
 */
export function useNoteAdd() {
  const { mutateAsync } = useRecordingAction<object>('recording_note_add')
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  /** Whether it was added; else `error` says why. */
  const add = async (note: NewNote) => {
    setIsPending(true)
    setError(null)
    try {
      await mutateAsync({ ...note, by: 'user' })
      return true
    } catch (why) {
      setError(why)
      return false
    } finally {
      setIsPending(false)
    }
  }
  return { add, isPending, error }
}
