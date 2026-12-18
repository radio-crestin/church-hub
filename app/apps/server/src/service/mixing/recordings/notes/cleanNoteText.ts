import { MixingInputError } from '../../console/mixingErrors'

const MAX_TEXT = 2000

/** A note's text, trimmed; refuses an empty or overlong one. */
export function cleanNoteText(text: string): string {
  const clean = text.trim()
  if (!clean) throw new MixingInputError('A note needs some text.')
  if (clean.length > MAX_TEXT) {
    throw new MixingInputError(`A note is at most ${MAX_TEXT} characters.`)
  }
  return clean
}
