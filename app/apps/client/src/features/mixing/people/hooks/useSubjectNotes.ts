import { useMemo } from 'react'

import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { SoundNote } from '../../agents/noteTypes'
import type { NoteSubject } from '../types'

const NONE: SoundNote[] = []

/** The sound notes about a performer or a band (its songs' too), newest first. */
export function useSubjectNotes(subject: NoteSubject): SoundNote[] {
  const notes =
    useMixingTool<SoundNote[]>('notes', 'sound_notes_get', {
      ...subject,
      limit: 100,
    }).data ?? NONE
  return useMemo(() => [...notes].reverse(), [notes])
}
