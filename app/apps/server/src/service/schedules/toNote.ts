export const MAX_NOTE_LENGTH = 5000

/** An item's note as it is stored: without space around it, null when empty. */
export function toNote(note: unknown): string | null {
  if (note === undefined || note === null) return null
  if (typeof note !== 'string') throw new Error('note must be a text or null')
  const text = note.replace(/\r\n?/g, '\n').trim()
  if (text.length > MAX_NOTE_LENGTH) {
    throw new Error(`note is longer than ${MAX_NOTE_LENGTH} characters`)
  }
  return text || null
}
