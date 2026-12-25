import { MixingInputError } from '../../console/mixingErrors'

const MAX_TEXT = 2000

/** A note's text, trimmed; refuses an overlong one, and an empty one unless it is a marker's. */
export function cleanNoteText(text: string, canBeEmpty = false): string {
  const clean = text.trim()
  if (!clean && !canBeEmpty)
    throw new MixingInputError('A note needs some text.')
  if (clean.length > MAX_TEXT) {
    throw new MixingInputError(`A note is at most ${MAX_TEXT} characters.`)
  }
  return clean
}
