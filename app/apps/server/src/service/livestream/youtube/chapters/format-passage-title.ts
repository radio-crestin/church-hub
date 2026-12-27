import type { PresentedVerse } from './presented-item'

type Position = Pick<PresentedVerse, 'chapter' | 'verse'>

/**
 * `Ioan 3:16-17`, or `Ioan 3:14-15,18` and `Ioan 3:36-4:2`: the verses of
 * each run, one after the other in the Bible.
 */
export function formatPassageTitle(
  bookName: string,
  runs: Position[][],
): string {
  let chapter: number | undefined
  const at = (position: Position) => {
    const text =
      position.chapter === chapter
        ? `${position.verse}`
        : `${position.chapter}:${position.verse}`
    chapter = position.chapter
    return text
  }
  const ranges = runs.map((run) =>
    // The first and the last verse, which are one for a single verse.
    run
      .filter((_, i) => i === 0 || i === run.length - 1)
      .map(at)
      .join('-'),
  )
  return `${bookName} ${ranges.join(',')}`
}
