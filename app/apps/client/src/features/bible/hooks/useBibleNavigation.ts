import { useCallback, useEffect, useRef, useState } from 'react'

import { createLogger } from '~/utils/logger'

const logger = createLogger('app:bible')

export type BibleNavigationLevel = 'books' | 'chapters' | 'verses'

export interface BibleNavigationState {
  translationId: number | undefined
  bookId: number | undefined
  bookName: string | undefined
  chapter: number | undefined
  /** The verse currently displayed on screen (green highlight) */
  presentedIndex: number | null
  /** The verse found by search navigation (indigo highlight) */
  searchedIndex: number | null
  searchQuery: string
  level: BibleNavigationLevel
}

export interface NavigateToVerseParams {
  translationId: number
  bookId: number
  bookName: string
  chapter: number
  verseIndex: number
}

export interface NavigateToChapterParams {
  bookId: number
  bookName: string
  chapter: number
  verseIndex?: number
  clearSearch?: boolean
  /** When true, sets searchedIndex instead of presentedIndex (selects verse without presenting) */
  selectOnly?: boolean
}

export interface UseBibleNavigationReturn {
  state: BibleNavigationState
  selectTranslation: (id: number) => void
  selectBook: (bookId: number, bookName: string, clearSearch?: boolean) => void
  selectChapter: (chapter: number) => void
  /** Sets the presented index (verse displayed on screen) */
  presentVerse: (index: number) => void
  /** Sets the searched index (verse highlighted but not presented) */
  setSearchedIndex: (index: number | null) => void
  /** Moves to next verse and presents it */
  nextVerse: () => void
  /** Moves to previous verse and presents it */
  previousVerse: () => void
  /** Clears the presentation */
  clearPresentation: () => void
  setSearchQuery: (query: string) => void
  clearSearch: () => void
  reset: () => void
  navigateToVerse: (params: NavigateToVerseParams) => void
  navigateToChapter: (params: NavigateToChapterParams) => void
}

const initialState: BibleNavigationState = {
  translationId: undefined,
  bookId: undefined,
  bookName: undefined,
  chapter: undefined,
  presentedIndex: null,
  searchedIndex: null,
  searchQuery: '',
  level: 'books',
}

/** The navigation at a chapter: presenting its verse, or only selecting it. */
function chapterState(
  prev: BibleNavigationState,
  params: NavigateToChapterParams,
): BibleNavigationState {
  const isSearchNavigation = params.clearSearch === false
  const selectOnly = params.selectOnly === true
  return {
    ...prev,
    bookId: params.bookId,
    bookName: params.bookName,
    chapter: params.chapter,
    // selectOnly: clear presentedIndex (select without presenting)
    // isSearchNavigation: keep presentedIndex only if staying in same chapter
    // default: set presentedIndex (present)
    presentedIndex: selectOnly
      ? null
      : isSearchNavigation
        ? prev.bookId === params.bookId && prev.chapter === params.chapter
          ? prev.presentedIndex
          : null
        : (params.verseIndex ?? null),
    searchedIndex:
      selectOnly || isSearchNavigation ? (params.verseIndex ?? null) : null,
    searchQuery: selectOnly ? '' : isSearchNavigation ? prev.searchQuery : '',
    level: 'verses',
  }
}

/**
 * The Bible page's place: books, a book's chapters or a chapter's verses.
 * Opened on a chapter's address, it starts at that chapter, so the page's
 * first frame is the chapter, never the books list.
 */
export function useBibleNavigation(
  initialTranslationId?: number,
  openingChapter?: NavigateToChapterParams,
): UseBibleNavigationReturn {
  const [state, setState] = useState<BibleNavigationState>(() => {
    const opening = { ...initialState, translationId: initialTranslationId }
    return openingChapter ? chapterState(opening, openingChapter) : opening
  })

  // Track the translation ID that was used to initialize/reset the navigation
  const activeTranslationIdRef = useRef<number | undefined>(undefined)

  // Back to the books when the primary translation changes, so the page shows
  // the selected translation's books. The first translation known (it loads
  // after the page on a reload) keeps the place the URL opened.
  useEffect(() => {
    if (initialTranslationId === undefined) return
    const previousTranslationId = activeTranslationIdRef.current
    if (previousTranslationId === initialTranslationId) return
    activeTranslationIdRef.current = initialTranslationId

    if (previousTranslationId === undefined) {
      setState((prev) => ({ ...prev, translationId: initialTranslationId }))
      return
    }
    // The search query stays, so a URL's search isn't cleared
    setState((prev) => ({
      ...initialState,
      translationId: initialTranslationId,
      searchQuery: prev.searchQuery,
    }))
  }, [initialTranslationId])

  const selectTranslation = useCallback((id: number) => {
    logger.info(`Select translation: ${id}`)
    setState(() => ({
      ...initialState,
      translationId: id,
    }))
  }, [])

  const selectBook = useCallback(
    (bookId: number, bookName: string, clearSearch = true) => {
      logger.info(`Select book: ${bookName} (id=${bookId})`)
      setState((prev) => ({
        ...prev,
        bookId,
        bookName,
        chapter: undefined,
        presentedIndex: null,
        searchedIndex: null,
        level: 'chapters',
        searchQuery: clearSearch ? '' : prev.searchQuery,
      }))
    },
    [],
  )

  const selectChapter = useCallback((chapter: number) => {
    logger.info(`Select chapter: ${chapter}`)
    setState((prev) => ({
      ...prev,
      chapter,
      presentedIndex: null,
      searchedIndex: null,
      level: 'verses',
    }))
  }, [])

  /** Sets the presented index */
  const presentVerse = useCallback((index: number) => {
    logger.info(`Present verse at index: ${index}`)
    setState((prev) => ({
      ...prev,
      presentedIndex: index,
      // Clear searchedIndex so selection matches presented verse
      searchedIndex: null,
    }))
  }, [])

  /** Sets the searched index (verse highlighted but not presented) */
  const setSearchedIndex = useCallback((index: number | null) => {
    setState((prev) => ({
      ...prev,
      searchedIndex: index,
    }))
  }, [])

  /** Moves to next verse and presents it */
  const nextVerse = useCallback(() => {
    logger.debug('Navigate to next verse')
    setState((prev) => ({
      ...prev,
      presentedIndex: (prev.presentedIndex ?? prev.searchedIndex ?? -1) + 1,
      searchedIndex: null, // Clear search highlight when presenting
    }))
  }, [])

  /** Moves to previous verse and presents it */
  const previousVerse = useCallback(() => {
    logger.debug('Navigate to previous verse')
    setState((prev) => ({
      ...prev,
      presentedIndex: Math.max(
        0,
        (prev.presentedIndex ?? prev.searchedIndex ?? 1) - 1,
      ),
      searchedIndex: null, // Clear search highlight when presenting
    }))
  }, [])

  const clearPresentation = useCallback(() => {
    logger.info('Clear Bible presentation')
    setState((prev) => ({
      ...prev,
      // Keep verse selected (indigo) so user can navigate with arrows and re-present with Enter
      searchedIndex: prev.presentedIndex,
      presentedIndex: null,
    }))
  }, [])

  const setSearchQuery = useCallback((query: string) => {
    setState((prev) => ({
      ...prev,
      searchQuery: query,
    }))
  }, [])

  const clearSearch = useCallback(() => {
    setState((prev) => ({
      ...prev,
      searchQuery: '',
    }))
  }, [])

  const reset = useCallback(() => {
    setState((prev) => ({
      ...initialState,
      translationId: prev.translationId,
    }))
  }, [])

  /** Navigate to a specific verse (used on initial sync from presentation) */
  const navigateToVerse = useCallback((params: NavigateToVerseParams) => {
    logger.info(
      `Navigate to verse: ${params.bookName} ${params.chapter}:${params.verseIndex} (translation=${params.translationId})`,
    )
    setState({
      translationId: params.translationId,
      bookId: params.bookId,
      bookName: params.bookName,
      chapter: params.chapter,
      presentedIndex: params.verseIndex,
      searchedIndex: null,
      searchQuery: '',
      level: 'verses',
    })
  }, [])

  /** Navigate to chapter (used by reference search and verse navigation) */
  const navigateToChapter = useCallback((params: NavigateToChapterParams) => {
    logger.info(
      `Navigate to chapter: ${params.bookName} ${params.chapter} (verseIndex=${params.verseIndex}, selectOnly=${params.selectOnly})`,
    )
    setState((prev) => chapterState(prev, params))
  }, [])

  return {
    state,
    selectTranslation,
    selectBook,
    selectChapter,
    presentVerse,
    setSearchedIndex,
    nextVerse,
    previousVerse,
    clearPresentation,
    setSearchQuery,
    clearSearch,
    reset,
    navigateToVerse,
    navigateToChapter,
  }
}
