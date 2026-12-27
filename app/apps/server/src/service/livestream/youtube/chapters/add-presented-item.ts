import type { PresentedItem, PresentedVerses } from './presented-item'

/** YouTube ignores every chapter when one is shorter than this. */
export const MIN_CHAPTER_MS = 10_000

/** An item in the log: shown from `at` (ms since the epoch) until the next. */
export type ChapterEntry = PresentedItem & { at: number }

/** Whether `entry` lists the verses, or now does: they are the next ones. */
function takesVerses(
  entry: PresentedVerses,
  verses: PresentedVerses['verses'],
) {
  const isListed = verses.every(({ chapter, verse }) =>
    entry.verses.some((v) => v.chapter === chapter && v.verse === verse),
  )
  if (isListed) return true
  const last = entry.verses.at(-1)
  const [next] = verses
  const isNext =
    next?.chapter === last?.chapter && next?.verse === (last?.verse ?? 0) + 1
  if (isNext) entry.verses.push(...verses)
  return isNext
}

/**
 * Adds what the screens show at `at` to the log (in place). A song's next
 * slide or a passage's next verse stays in its entry; the next verse of a
 * chapter extends the verse entry (Ioan 3:16 → Ioan 3:16-17); an entry shown
 * for less than MIN_CHAPTER_MS gives way to the next (passing through).
 */
export function addPresentedItem(
  log: ChapterEntry[],
  item: PresentedItem,
  at: number,
): void {
  const last = log.at(-1)
  if (last?.key === item.key) {
    if (!('verses' in item) || !('verses' in last)) return
    if (takesVerses(last, item.verses)) return
  }
  if (last && at - last.at < MIN_CHAPTER_MS) {
    log.pop()
    addPresentedItem(log, item, at)
    return
  }
  log.push({ ...item, at })
}
