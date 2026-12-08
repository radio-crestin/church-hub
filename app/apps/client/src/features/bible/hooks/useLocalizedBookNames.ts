import { skipToken, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import bibleBooksEn from '~/i18n/locales/en/bibleBooks.json'
import bibleBooksRo from '~/i18n/locales/ro/bibleBooks.json'
import { useSelectedBibleTranslations } from './useSelectedBibleTranslations'

type BibleBooksMap = Record<string, { name: string; short: string }>

/** The app's own languages' book names ship with it. */
const APP_LANGUAGE_BOOKS: Record<string, BibleBooksMap> = {
  en: bibleBooksEn,
  ro: bibleBooksRo,
}

/** The ~50 other languages' load when a Bible in that language is shown. */
const OTHER_LANGUAGE_BOOKS = Object.fromEntries(
  Object.entries(
    import.meta.glob<BibleBooksMap>(
      [
        '../../../i18n/locales/*/bibleBooks.json',
        '!../../../i18n/locales/{en,ro}/bibleBooks.json',
      ],
      { import: 'default' },
    ),
  ).map(([path, load]) => [path.split('/').at(-2) as string, load]),
)

const hasBookNames = (language: string) =>
  language in APP_LANGUAGE_BOOKS || language in OTHER_LANGUAGE_BOOKS

/**
 * Normalizes a language code to find the best match in available translations
 * e.g., "auto" -> user's language, "en-US" -> "en"
 */
function normalizeLanguage(language: string, userLanguage: string): string {
  // If "auto" or empty, use user's language
  if (!language || language === 'auto') {
    return userLanguage
  }

  // First try exact match
  if (hasBookNames(language)) {
    return language
  }

  // Try base language (e.g., "en-US" -> "en")
  const baseLang = language.split('-')[0]
  if (hasBookNames(baseLang)) {
    return baseLang
  }

  // Fall back to user's language
  return userLanguage
}

/**
 * Hook to get localized book names based on the primary Bible translation's language
 *
 * Priority:
 * 1. Primary translation's language (if bibleBooks.json exists for it)
 * 2. User's current app language (fallback, also while the first loads)
 * 3. English (ultimate fallback)
 */
export function useLocalizedBookNames() {
  const { i18n } = useTranslation()
  const { primaryTranslation } = useSelectedBibleTranslations()

  const userLanguage = i18n.language?.split('-')[0] || 'en'

  // Determine which language to use for book names
  const bookNamesLanguage = useMemo(() => {
    if (!primaryTranslation) {
      return userLanguage
    }

    return normalizeLanguage(primaryTranslation.language, userLanguage)
  }, [primaryTranslation, userLanguage])

  const { data: loadedBooks } = useQuery({
    queryKey: ['bible-book-names', bookNamesLanguage],
    queryFn: OTHER_LANGUAGE_BOOKS[bookNamesLanguage] ?? skipToken,
    staleTime: Infinity,
  })

  const bibleBooks =
    APP_LANGUAGE_BOOKS[bookNamesLanguage] ??
    loadedBooks ??
    APP_LANGUAGE_BOOKS[userLanguage] ??
    APP_LANGUAGE_BOOKS.en

  /**
   * Get the localized book name for a given book code
   * Returns undefined if no translation is available (to indicate the book should be hidden)
   */
  const getBookName = useMemo(() => {
    return (bookCode: string): string | undefined => {
      const entry = bibleBooks[bookCode]
      return entry?.name
    }
  }, [bibleBooks])

  /**
   * Check if a book has a translation available
   */
  const hasBookTranslation = useMemo(() => {
    return (bookCode: string): boolean => {
      return !!bibleBooks[bookCode]?.name
    }
  }, [bibleBooks])

  return { getBookName, hasBookTranslation }
}
