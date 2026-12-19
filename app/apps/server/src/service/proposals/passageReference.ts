import type { BibleProposalTarget } from './types'

/** "Ioan 3:16", "Ioan 3:16-18" or "Ioan 3:36-4:2". */
export function passageReference(passage: BibleProposalTarget): string {
  const { bookName, startChapter, startVerse, endChapter, endVerse } = passage
  const start = `${bookName} ${startChapter}:${startVerse}`
  if (startChapter !== endChapter) return `${start}-${endChapter}:${endVerse}`
  return startVerse === endVerse ? start : `${start}-${endVerse}`
}
