import { useQueries } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { versesQuery } from './useVerses'
import type { BibleBook, BibleVerse } from '../types'
import {
  type ChapterRef,
  chapterRefsAround,
  OPENING_CHAPTER_RANGE,
} from '../utils/chapterRefsAround'

export interface ChapterData {
  bookId: number
  bookName: string
  bookCode: string
  chapter: number
  verses: BibleVerse[]
  isLoading: boolean
}

interface UseInfiniteChaptersProps {
  books: BibleBook[]
  currentBookId: number | undefined
  currentChapter: number | undefined
  enabled: boolean
}

interface UseInfiniteChaptersReturn {
  chapters: ChapterData[]
  isLoading: boolean
  loadPrevious: () => void
  loadNext: () => void
  canLoadPrevious: boolean
  canLoadNext: boolean
  isLoadingPrevious: boolean
  isLoadingNext: boolean
}

/**
 * Hook for infinite scroll through Bible chapters
 * Manages loading chapters before and after the current position
 */
export function useInfiniteChapters({
  books,
  currentBookId,
  currentChapter,
  enabled,
}: UseInfiniteChaptersProps): UseInfiniteChaptersReturn {
  // Track the range of chapters to load relative to current position
  const [loadedRange, setLoadedRange] = useState(OPENING_CHAPTER_RANGE)

  // Reset range when current chapter changes
  useEffectOnChange(() => {
    setLoadedRange(OPENING_CHAPTER_RANGE)
  }, [currentBookId, currentChapter])

  // Calculate all chapter references to fetch
  const chapterRefs = useMemo((): ChapterRef[] => {
    if (!enabled || !currentBookId || !currentChapter) return []
    return chapterRefsAround(books, currentBookId, currentChapter, loadedRange)
  }, [books, currentBookId, currentChapter, loadedRange, enabled])

  // Fetch all chapters in the range
  const queries = useQueries({
    queries: chapterRefs.map((ref) => ({
      ...versesQuery(ref.bookId, ref.chapter),
      enabled: enabled && !!ref.bookId && !!ref.chapter,
    })),
  })

  // Combine query results with chapter info
  const chapters = useMemo((): ChapterData[] => {
    return chapterRefs.map((ref, index) => {
      const book = books[ref.bookIndex]
      const query = queries[index]
      return {
        bookId: ref.bookId,
        bookName: book?.bookName || '',
        bookCode: book?.bookCode || '',
        chapter: ref.chapter,
        verses: query?.data || [],
        isLoading: query?.isLoading || false,
      }
    })
  }, [chapterRefs, queries, books])

  // Check if we can load more
  const canLoadPrevious = useMemo(() => {
    if (chapterRefs.length === 0) return false
    const first = chapterRefs[0]
    // Can load more if not at Genesis 1
    return first.bookIndex > 0 || first.chapter > 1
  }, [chapterRefs])

  const canLoadNext = useMemo(() => {
    if (chapterRefs.length === 0) return false
    const last = chapterRefs[chapterRefs.length - 1]
    const lastBook = books[last.bookIndex]
    // Can load more if not at last chapter of last book
    return (
      last.bookIndex < books.length - 1 || last.chapter < lastBook?.chapterCount
    )
  }, [chapterRefs, books])

  // Loading states for edges
  const isLoadingPrevious = queries[0]?.isLoading || false
  const isLoadingNext = queries[queries.length - 1]?.isLoading || false

  // Load more chapters
  const loadPrevious = useCallback(() => {
    if (canLoadPrevious) {
      setLoadedRange((prev) => ({ ...prev, before: prev.before + 2 }))
    }
  }, [canLoadPrevious])

  const loadNext = useCallback(() => {
    if (canLoadNext) {
      setLoadedRange((prev) => ({ ...prev, after: prev.after + 2 }))
    }
  }, [canLoadNext])

  const isLoading = queries.some((q) => q.isLoading)

  return {
    chapters,
    isLoading,
    loadPrevious,
    loadNext,
    canLoadPrevious,
    canLoadNext,
    isLoadingPrevious,
    isLoadingNext,
  }
}
