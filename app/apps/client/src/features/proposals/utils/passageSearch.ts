import { booksQuery } from '~/features/bible/hooks/useBooks'
import { primaryTranslationId } from '~/features/bible/loaders/primaryTranslationId'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { passageLabel } from './passageLabel'
import type { BibleProposalTarget } from '../types'

/**
 * Where the Bible page opens a proposed passage: its first verse selected,
 * not presented, in the translation the page reads (its books have their own
 * ids). A book that translation lacks opens as a search for the passage.
 */
export async function passageSearch(target: BibleProposalTarget) {
  const translationId = (await primaryTranslationId()) ?? target.translationId
  const books = (await cacheQuery(booksQuery(translationId))) ?? []
  const book = books.find((b) => b.bookCode === target.bookCode)
  if (!book) {
    return {
      q: passageLabel(
        target.bookName,
        target.startChapter,
        target.startVerse,
        target.endVerse,
      ),
    }
  }
  return {
    book: book.id,
    bookName: book.bookName,
    chapter: target.startChapter,
    verse: target.startVerse,
    select: true,
  }
}
