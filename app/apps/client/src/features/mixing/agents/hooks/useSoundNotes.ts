import { useMixingTool } from './useMixingTool'
import type { SoundNote } from '../noteTypes'

/** The newest 500 sound notes, oldest first: one read the strips, the Detail pane and Changes share. */
export function useSoundNotes(enabled = true) {
  return useMixingTool<SoundNote[]>(
    'notes',
    'sound_notes_get',
    { limit: 500 },
    enabled,
  )
}
