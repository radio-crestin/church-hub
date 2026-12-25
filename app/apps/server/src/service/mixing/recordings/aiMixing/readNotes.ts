import { join } from 'node:path'

import { type AiMixingNote, noteSchema } from './manifestSchema'
import { readJsonFile } from './readJsonFile'

/** A recording's notes, and whether some couldn't be read. */
export function readNotes(dir: string): {
  notes: AiMixingNote[]
  damaged: boolean
} {
  const read = readJsonFile(join(dir, 'notes.json'))
  if (read === undefined) return { notes: [], damaged: false }
  if (!Array.isArray(read)) return { notes: [], damaged: true }
  const notes = read.flatMap((note) => noteSchema.safeParse(note).data ?? [])
  return { notes, damaged: notes.length < read.length }
}
