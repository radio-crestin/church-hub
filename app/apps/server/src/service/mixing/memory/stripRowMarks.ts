import { oneLine } from './oneLine'
import { authorMark, REPLACES_MARK, ROW_PREFIX } from './rowMarks'

export interface StrippedText {
  /** Just the finding. */
  text: string
  /** What was taken off, in the order it appeared. */
  removed: string[]
}

/**
 * Takes the marks the server adds itself off a text an agent (or the app)
 * gave: a row's prefix at the front, and any mix of author marks and
 * "(replaces …)" notes at the end, however many times they were copied in.
 * Only these exact patterns, only at the ends.
 */
export function stripRowMarks(text: string, names: string[]): StrippedText {
  const author = authorMark(names)
  let rest = oneLine(text)
  const removed: string[] = []
  for (;;) {
    const mark = author.exec(rest) ?? REPLACES_MARK.exec(rest)
    if (!mark) break
    removed.unshift(mark[0].trim())
    rest = rest.slice(0, mark.index)
  }
  const prefix = ROW_PREFIX.exec(rest)
  if (prefix) {
    removed.unshift(prefix[0].trim())
    rest = rest.slice(prefix[0].length)
  }
  return { text: rest.trim(), removed }
}
