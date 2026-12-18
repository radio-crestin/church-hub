import type { SoundNote } from './types'
import { MixingInputError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'

/** People change any note; an agent only agents' notes: what the user wrote wins. */
export function requireNoteEditable(note: SoundNote, caller: ToolCaller): void {
  if (caller.kind === 'user' || note.author === 'agent') return
  throw new MixingInputError(
    "The user wrote this note: don't change it. If you disagree, write a new note saying why.",
  )
}
