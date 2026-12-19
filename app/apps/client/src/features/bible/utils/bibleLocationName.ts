/** A place in the Bible page: the books, a search, a book or one chapter. */
export interface BibleLocation {
  searchQuery?: string
  bookName?: string
  chapter?: number
}

/** The names of the two places that have no book: the Bible and a search. */
export interface BibleLocationNames {
  bible: string
  search: string
}

/** A location's name, as the page's title and its way back read it. */
export function bibleLocationName(
  { searchQuery, bookName, chapter }: BibleLocation,
  names: BibleLocationNames,
) {
  if (bookName && chapter !== undefined) return `${bookName} ${chapter}`
  if (bookName) return bookName
  if (searchQuery) return names.search
  return names.bible
}
