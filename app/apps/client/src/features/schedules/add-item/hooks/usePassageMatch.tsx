import { FileText } from 'lucide-react'

import {
  useBooks,
  useChapters,
  useDefaultBibleTranslation,
} from '~/features/bible/hooks'
import { passageRangeToReadingFields } from '../../utils/passageRangeToReadingFields'
import { PassagePreview } from '../components/PassagePreview'
import type { AddItemMatch } from '../types'
import { readTypedPassage } from '../utils/readTypedPassage'

/** The Bible passage typed, once its chapter and verses are known to exist. */
export function usePassageMatch(typed: string): {
  passage: AddItemMatch | null
  isSettled: boolean
} {
  const { translation, isLoading } = useDefaultBibleTranslation()
  const { data: books, isLoading: areBooksLoading } = useBooks(translation?.id)
  const canBeOne = /\d/.test(typed)
  const input = canBeOne ? typed : ''
  const book = readTypedPassage({ input, books: books ?? [] }).matchedBook
  const { data: chapters, isLoading: areChaptersLoading } = useChapters(
    book?.id,
  )

  if (!canBeOne) return { passage: null, isSettled: true }
  if (!translation) return { passage: null, isSettled: !isLoading }
  if (!books || (book && !chapters)) {
    return {
      passage: null,
      isSettled: !areBooksLoading && !areChaptersLoading,
    }
  }

  const parsed = readTypedPassage({ input, books, chapters })
  if (!book || parsed.status !== 'valid')
    return { passage: null, isSettled: true }
  return {
    passage: {
      key: 'passage',
      icon: FileText,
      title: parsed.formattedReference ?? typed,
      detail: translation.name,
      adds: {
        slideType: 'versete_tineri',
        verseteTineriEntries: [
          {
            translationId: translation.id,
            ...passageRangeToReadingFields(parsed),
          },
        ],
      },
      preview: <PassagePreview bookId={book.id} passage={parsed} />,
    },
    isSettled: true,
  }
}
