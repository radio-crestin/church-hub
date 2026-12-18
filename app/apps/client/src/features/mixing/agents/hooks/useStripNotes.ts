import { useMemo } from 'react'

import { useSoundNotes } from './useSoundNotes'
import type { SoundNote } from '../noteTypes'

const NONE: SoundNote[] = []

/** One strip's sound notes (`channel:3`), newest first. */
export function useStripNotes(stripKey: string): SoundNote[] {
  const notes = useSoundNotes().data ?? NONE
  return useMemo(
    () => notes.filter((note) => note.strip === stripKey).reverse(),
    [notes, stripKey],
  )
}
