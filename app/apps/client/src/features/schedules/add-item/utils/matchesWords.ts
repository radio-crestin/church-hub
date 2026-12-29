import { normalizeForSearch } from '~/utils/normalizeForSearch'

const wordsOf = (text: string) =>
  normalizeForSearch(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** Whether each word typed starts a word of the name: "vid bot" is "Video botez". */
export function matchesWords(typed: string, name: string): boolean {
  const words = wordsOf(name)
  const starts = wordsOf(typed)
  return (
    starts.length > 0 &&
    starts.every((start) => words.some((word) => word.startsWith(start)))
  )
}
