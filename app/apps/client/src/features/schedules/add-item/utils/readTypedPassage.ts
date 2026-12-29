import {
  type ParsedPassageRange,
  type ParsePassageRangeParams,
  parsePassageRange,
} from '~/features/bible/utils/parsePassageRange'
import { separateVerse } from '~/features/bible/utils/separateVerse'

/** The passage typed ("Ioan 3 16", "Ioan 3:16-18"), or a chapter ("Ioan 3"), whole. */
export function readTypedPassage({
  input,
  books,
  chapters,
}: ParsePassageRangeParams): ParsedPassageRange {
  const typed = separateVerse(input.trim())
  const passage = parsePassageRange({ input: typed, books, chapters })
  if (passage.status !== 'invalid_format') return passage

  const start = parsePassageRange({ input: `${typed}:1`, books, chapters })
  const chapter = chapters?.find((c) => c.chapter === start.startChapter)
  if (!chapter) return start
  return parsePassageRange({
    input: `${typed}:1-${chapter.verseCount}`,
    books,
    chapters,
  })
}
