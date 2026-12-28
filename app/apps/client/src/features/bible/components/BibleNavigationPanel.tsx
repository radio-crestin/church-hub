import { BookOpen, Loader2, Search, SearchX, Sparkles } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useSidebarItemShortcuts } from '~/features/sidebar-config'
import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { revealSearchField } from '~/ui/layout/revealSearchField'
import { type ContextMenuItem, useContextMenu } from '~/ui/menu'
import { EmptyState } from '~/ui/page'
import { getScrollContainer } from '~/ui/scroll/getScrollContainer'
import { smoothScrollIntoView } from '~/ui/scroll/smoothScrollIntoView'
import { ClearSearchButton, HighlightedText } from '~/ui/search'
import { isTouchScreen } from '~/utils/isTouchScreen'
import { BooksList } from './BooksList'
import { ChaptersGrid } from './ChaptersGrid'
import { VersesList } from './VersesList'
import {
  useAIBibleSearch,
  useBibleAISearchSettings,
  useBooks,
  useChapters,
  useInfiniteChapters,
  useLocalizedBookNames,
  useSearchBible,
  useSelectedBibleTranslations,
  useSmartSearch,
} from '../hooks'
import type { UseBibleNavigationReturn } from '../hooks/useBibleNavigation'
import type { VerseMenuTarget } from '../hooks/useVerseMenuItems'
import type {
  AIBibleSearchResult,
  BibleSearchResult,
  BibleVerse,
} from '../types'

const SEARCH_DEBOUNCE_MS = 500

interface BibleNavigationPanelProps {
  navigation: UseBibleNavigationReturn
  /** Picks a verse in the reader; without it the verses are only read. */
  onSelectVerse?: (verse: BibleVerse, index: number) => void
  onSelectSearchResult: (result: BibleSearchResult) => void
  onPresentSearched?: () => void
  onNextVerse?: () => void
  onPreviousVerse?: () => void
  focusTrigger?: number
  // URL navigation callbacks
  onNavigateToBook?: (bookId: number, bookName: string) => void
  onNavigateToChapter?: (
    bookId: number,
    bookName: string,
    chapter: number,
    verse?: number,
  ) => void
  onSearchQueryChange?: (query: string) => void
  /** The page's rows for a verse's right-click menu, in the reader and in search results. */
  verseMenuItems?: (verse: VerseMenuTarget) => ContextMenuItem[]
}

export function BibleNavigationPanel({
  navigation,
  onSelectVerse,
  onSelectSearchResult,
  onPresentSearched,
  onNextVerse,
  onPreviousVerse,
  focusTrigger,
  onNavigateToBook,
  onNavigateToChapter,
  onSearchQueryChange,
  verseMenuItems,
}: BibleNavigationPanelProps) {
  const { t } = useTranslation('bible')
  const searchInputRef = useRef<HTMLInputElement>(null)
  const { getBookName } = useLocalizedBookNames()
  const { state, selectBook, selectChapter, setSearchQuery, clearSearch } =
    navigation

  // Local state for immediate input feedback (decoupled from URL state)
  // Always default to empty string to prevent controlled/uncontrolled input warnings
  const [localQuery, setLocalQuery] = useState(state.searchQuery ?? '')
  // Track if user manually triggered full text search (not automatic)
  const [isTextSearchTriggered, setIsTextSearchTriggered] = useState(false)
  // Track whether user is actively typing to prevent external sync from overwriting
  const isUserTypingRef = useRef(false)
  // Track if text has been selected once (to allow normal selection on second click)
  const hasSelectedAllRef = useRef(false)
  // Track navigation state before search was initiated (to restore when search is cleared)
  const preSearchStateRef = useRef<{
    level: typeof state.level
    bookId: typeof state.bookId
    bookName: typeof state.bookName
    chapter: typeof state.chapter
    presentedIndex: typeof state.presentedIndex
    searchedIndex: typeof state.searchedIndex
  } | null>(null)

  // Debounced query for text search API calls
  const { debouncedValue: debouncedQuery, isPending } = useDebouncedValue(
    localQuery,
    SEARCH_DEBOUNCE_MS,
  )

  const { primaryTranslation, selectedTranslations } =
    useSelectedBibleTranslations()

  // Always use the primary translation for all data fetching
  const translationId = primaryTranslation?.id

  const { data: books = [], isLoading: isLoadingBooks } =
    useBooks(translationId)
  const { data: chapters = [], isLoading: isLoadingChapters } = useChapters(
    state.bookId,
  )

  // Get the book code for the current book
  const currentBook = books.find((b) => b.id === state.bookId)
  const bookCode = currentBook?.bookCode || ''

  // Use infinite chapters hook for seamless scrolling through chapters and books
  const {
    chapters: infiniteChapters,
    isLoading: isLoadingVerses,
    loadPrevious,
    loadNext,
    canLoadPrevious,
    canLoadNext,
    isLoadingPrevious,
    isLoadingNext,
  } = useInfiniteChapters({
    books,
    currentBookId: state.bookId,
    currentChapter: state.chapter,
    enabled: state.level === 'verses' && !!state.bookId && !!state.chapter,
  })

  // Get current chapter verses for compatibility
  const currentChapterData = infiniteChapters.find(
    (ch) => ch.bookId === state.bookId && ch.chapter === state.chapter,
  )
  const verses = currentChapterData?.verses || []

  // Smart search uses local query for immediate reference detection (e.g., "John 3:16")
  // Must be defined before the URL sync effect that uses isReferenceSearch
  const { isReferenceSearch } = useSmartSearch({
    searchQuery: localQuery,
    books,
    navigation,
    enabled: localQuery.length >= 2,
    onNavigateToBook,
    onNavigateToChapter: onNavigateToChapter
      ? (bookId, bookName, chapter, verse) => {
          // Pass verse to URL navigation - URL sync will handle setting searchedIndex
          onNavigateToChapter(bookId, bookName, chapter, verse)
        }
      : undefined,
  })

  // Sync local state when navigation searchQuery changes externally (e.g., from URL)
  // Only sync when user is NOT currently typing (don't overwrite user input mid-typing)
  useEffect(() => {
    if (!isUserTypingRef.current && state.searchQuery !== localQuery) {
      setLocalQuery(state.searchQuery ?? '')
    }
  }, [state.searchQuery])

  // Handle user input - mark as user typing and capture pre-search state
  const handleQueryChange = useCallback(
    (value: string) => {
      isUserTypingRef.current = true // Mark as user typing

      // Capture navigation state when user STARTS typing (first character)
      // This must happen before any search/smart-search can navigate away
      const wasEmpty = localQuery.length === 0
      const willHaveContent = value.length > 0

      if (wasEmpty && willHaveContent && !preSearchStateRef.current) {
        // User is starting to type - save current navigation state immediately
        // This captures state before smart search can match book names and navigate
        preSearchStateRef.current = {
          level: state.level,
          bookId: state.bookId,
          bookName: state.bookName,
          chapter: state.chapter,
          presentedIndex: state.presentedIndex,
          searchedIndex: state.searchedIndex,
        }
      }

      setLocalQuery(value)
    },
    [localQuery, state],
  )

  // Sync debounced query to URL (for URL-based navigation)
  // Only sync when user typed (not external), debounce completed, and not a reference search
  useEffect(() => {
    if (
      localQuery === debouncedQuery &&
      isUserTypingRef.current &&
      debouncedQuery !== state.searchQuery &&
      !isReferenceSearch
    ) {
      // Reset typing flag before sync - allows external syncs again
      isUserTypingRef.current = false
      if (onSearchQueryChange) {
        onSearchQueryChange(debouncedQuery)
      } else {
        setSearchQuery(debouncedQuery)
      }
    }
  }, [
    debouncedQuery,
    state.searchQuery,
    localQuery,
    setSearchQuery,
    onSearchQueryChange,
    isReferenceSearch,
  ])

  // Opening the page focuses the search, where there's a keyboard to type
  // with: on a touch screen it would pop the on-screen keyboard up.
  useEffect(() => {
    if (!isTouchScreen()) searchInputRef.current?.focus({ preventScroll: true })
  }, [])

  // Focus search input when focusTrigger changes (from keyboard shortcut).
  // Select its text too: when the box already has the focus (right after a
  // search + Enter), focus() changes nothing, onFocus never runs, and the next
  // reference typed would be glued to the previous one.
  useEffectOnChange(() => {
    if (focusTrigger && focusTrigger > 0) {
      // Small delay to ensure window is fully focused and state updates have settled
      const timeoutId = setTimeout(() => {
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      }, 50)
      return () => clearTimeout(timeoutId)
    }
  }, [focusTrigger])

  // Text search uses debounced query for API calls - only runs when manually triggered
  const { data: searchResults, isLoading: isSearching } = useSearchBible(
    debouncedQuery,
    translationId,
    50,
    isTextSearchTriggered && !isReferenceSearch, // Only run when manually triggered
  )

  // AI Search
  const { isEnabled: aiSearchAvailable } = useBibleAISearchSettings()
  const aiSearchMutation = useAIBibleSearch()

  // Get search shortcut for display from sidebar config
  const sidebarShortcuts = useSidebarItemShortcuts()
  const searchBibleShortcut = useMemo(() => {
    const bibleShortcut = sidebarShortcuts.find((s) => s.route === '/bible')
    return bibleShortcut?.shortcut
  }, [sidebarShortcuts])
  const [aiSearchResults, setAiSearchResults] = useState<AIBibleSearchResult[]>(
    [],
  )
  const [isAISearchActive, setIsAISearchActive] = useState(false)
  // Track focused search result for keyboard navigation
  const [focusedResultIndex, setFocusedResultIndex] = useState<number>(-1)

  // Handle AI search button click
  const handleAISearch = useCallback(async () => {
    if (!localQuery.trim() || aiSearchMutation.isPending) return

    setIsAISearchActive(true)
    setIsTextSearchTriggered(false)
    // Update URL immediately so keyboard shortcuts are enabled
    if (onSearchQueryChange) {
      onSearchQueryChange(localQuery)
    } else {
      setSearchQuery(localQuery)
    }
    try {
      const response = await aiSearchMutation.mutateAsync({
        query: localQuery,
        translationId,
      })
      setAiSearchResults(response.results)
    } catch {
      setAiSearchResults([])
    }
  }, [
    localQuery,
    translationId,
    aiSearchMutation,
    onSearchQueryChange,
    setSearchQuery,
  ])

  // Wrap onSelectSearchResult to clear pre-search state and typing flag before navigating
  // This prevents the restore effect from overriding the search result navigation,
  // and prevents the debounce sync from re-navigating back to the search query URL
  const handleSelectSearchResult = useCallback(
    (result: BibleSearchResult) => {
      preSearchStateRef.current = null
      isUserTypingRef.current = false
      onSelectSearchResult(result)
    },
    [onSelectSearchResult],
  )

  // Handle manual text search button click
  const handleTextSearch = useCallback(() => {
    if (!localQuery.trim()) return
    setIsTextSearchTriggered(true)
    setIsAISearchActive(false)
    setAiSearchResults([])
    // Update URL immediately so keyboard shortcuts are enabled
    if (onSearchQueryChange) {
      onSearchQueryChange(localQuery)
    } else {
      setSearchQuery(localQuery)
    }
  }, [localQuery, onSearchQueryChange, setSearchQuery])

  // Clear search results when query changes. A search the address brings back
  // (Back from one of its results) shows its results again.
  useEffectOnChange(() => {
    if (isAISearchActive) {
      setIsAISearchActive(false)
      setAiSearchResults([])
    }
    setIsTextSearchTriggered(localQuery !== '' && !isUserTypingRef.current)
  }, [localQuery])

  // Reset focused index when search results change
  useEffectOnChange(() => {
    setFocusedResultIndex(-1)
  }, [searchResults, aiSearchResults])

  const handleSelectVerse = (
    index: number,
    chapterNum?: number,
    verseBookId?: number,
    verseBookName?: string,
  ) => {
    // Find the chapter data from infinite chapters
    const targetBookId = verseBookId ?? state.bookId
    const targetChapter = chapterNum ?? state.chapter
    const chapterData = infiniteChapters.find(
      (ch) => ch.bookId === targetBookId && ch.chapter === targetChapter,
    )
    const verse = chapterData?.verses[index]

    if (!verse) return

    // If verse is from a different book or chapter, navigate first
    if (
      (verseBookId !== undefined && verseBookId !== state.bookId) ||
      (chapterNum !== undefined && chapterNum !== state.chapter)
    ) {
      const bookName = verseBookName ?? state.bookName
      if (onNavigateToChapter && bookName) {
        onNavigateToChapter(targetBookId!, bookName, targetChapter!, index + 1)
      } else if (verseBookId !== undefined && verseBookId !== state.bookId) {
        selectBook(verseBookId, verseBookName || '', false)
        selectChapter(targetChapter!)
      } else {
        selectChapter(targetChapter!)
      }
      // Present the verse after navigation
      setTimeout(() => {
        onSelectVerse?.(verse, index)
      }, 50)
      return
    }

    // Same chapter - use normal logic
    onSelectVerse?.(verse, index)
  }

  // Show text search results only when user manually triggered full text search
  const isTextSearchActive =
    isTextSearchTriggered && localQuery.length >= 2 && !isReferenceSearch

  // Restore navigation state when search is cleared
  // State capture happens synchronously in handleQueryChange (before URL sync)
  useEffect(() => {
    if (!isTextSearchActive && !localQuery && preSearchStateRef.current) {
      // Restore saved state when search is fully cleared (by any means - X button or manual delete)
      const savedState = preSearchStateRef.current
      preSearchStateRef.current = null

      // Navigate back to the saved state
      if (
        savedState.level === 'verses' &&
        savedState.bookId &&
        savedState.bookName &&
        savedState.chapter
      ) {
        // Calculate verse number (1-based) from index (0-based)
        const verseNumber =
          savedState.presentedIndex !== null
            ? savedState.presentedIndex + 1
            : savedState.searchedIndex !== null
              ? savedState.searchedIndex + 1
              : undefined

        if (onNavigateToChapter) {
          onNavigateToChapter(
            savedState.bookId,
            savedState.bookName,
            savedState.chapter,
            verseNumber,
          )
        } else {
          selectBook(savedState.bookId, savedState.bookName, false)
          selectChapter(savedState.chapter)
        }
      } else if (
        savedState.level === 'chapters' &&
        savedState.bookId &&
        savedState.bookName
      ) {
        if (onNavigateToBook) {
          onNavigateToBook(savedState.bookId, savedState.bookName)
        } else {
          selectBook(savedState.bookId, savedState.bookName, false)
        }
      }
    }
  }, [
    isTextSearchActive,
    localQuery,
    onNavigateToChapter,
    onNavigateToBook,
    selectBook,
    selectChapter,
  ])

  // Focus search input when returning to search results (e.g., after pressing Escape from verse view)
  // This tracks when we transition back to showing search results
  const wasShowingSearchResultsRef = useRef(false)
  useEffect(() => {
    const isShowingSearchResults = isTextSearchActive && state.level === 'books'
    // Focus when transitioning TO search results view
    if (
      isShowingSearchResults &&
      !wasShowingSearchResultsRef.current &&
      !isTouchScreen()
    ) {
      searchInputRef.current?.focus()
    }
    wasShowingSearchResultsRef.current = isShowingSearchResults
  }, [isTextSearchActive, state.level])

  // Back from a chapter, the search and the list under it show from the top:
  // on a phone the page itself scrolls, and would stay where the verses were.
  const panelRef = useRef<HTMLDivElement>(null)
  const previousLevelRef = useRef(state.level)
  useLayoutEffect(() => {
    const leftVerses =
      previousLevelRef.current === 'verses' && state.level !== 'verses'
    previousLevelRef.current = state.level
    if (leftVerses && panelRef.current) {
      getScrollContainer(panelRef.current).scrollTop = 0
    }
  }, [state.level])

  // Get the current search results for keyboard navigation
  const currentSearchResults = isAISearchActive
    ? aiSearchResults
    : searchResults?.results || []

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Handle search results navigation when results are visible
    if (isTextSearchActive && currentSearchResults.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setFocusedResultIndex((prev) =>
          prev < currentSearchResults.length - 1 ? prev + 1 : prev,
        )
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setFocusedResultIndex((prev) => (prev > 0 ? prev - 1 : prev))
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        // Select the focused result, or the first result if none is focused
        const indexToSelect = focusedResultIndex >= 0 ? focusedResultIndex : 0
        if (indexToSelect < currentSearchResults.length) {
          const result = currentSearchResults[
            indexToSelect
          ] as BibleSearchResult
          handleSelectSearchResult(result)
        }
        return
      }
    }

    // Trigger text search on Enter if query is typed but search not triggered yet
    if (
      e.key === 'Enter' &&
      localQuery.trim() &&
      !isTextSearchTriggered &&
      !isReferenceSearch
    ) {
      e.preventDefault()
      handleTextSearch()
      return
    }

    // Handle Enter to present when already at verse level (existing behavior)
    if (e.key === 'Enter' && onPresentSearched) {
      e.preventDefault()
      onPresentSearched()
      return
    }

    // Handle arrow keys for verse navigation when in verses view
    if (state.level !== 'verses' || verses.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      onNextVerse?.()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      onPreviousVerse?.()
    }
  }

  const showPendingIndicator = isPending && localQuery.length >= 2

  const handleClearSearch = () => {
    // Just clear the query - the effect will handle restoring pre-search navigation state
    handleQueryChange('')
    clearSearch()
  }

  return (
    <div
      ref={panelRef}
      className="flex flex-col lg:h-full bg-panel lg:rounded-xl lg:border lg:border-line"
    >
      <div className="p-3 space-y-2 border-b border-line">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-hint"
              strokeWidth={1.5}
            />
            <input
              ref={searchInputRef}
              data-testid="bible-search"
              data-slide-navigation=""
              type="text"
              value={localQuery}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onMouseDown={(e) => {
                if (localQuery) {
                  // If already selected all once, allow normal selection behavior
                  if (hasSelectedAllRef.current) return
                  e.preventDefault()
                  e.currentTarget.focus()
                  e.currentTarget.select()
                  hasSelectedAllRef.current = true
                }
              }}
              onFocus={(e) => {
                e.target.select()
                hasSelectedAllRef.current = true
                revealSearchField(e.target)
              }}
              onBlur={() => {
                hasSelectedAllRef.current = false
              }}
              placeholder={t('search.placeholder')}
              className={`w-full h-9 pl-9 text-sm bg-field rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus ${
                searchBibleShortcut && !localQuery ? 'pr-20 touch:pr-9' : 'pr-9'
              }`}
            />
            {(showPendingIndicator || aiSearchMutation.isPending) && (
              <div className="absolute top-1/2 -translate-y-1/2 flex items-center gap-1 right-9">
                {aiSearchMutation.isPending ? (
                  <>
                    <Sparkles
                      className="w-3 h-3 text-fg-hint"
                      strokeWidth={2}
                    />
                    <span className="text-xs text-fg-hint">
                      {t('search.aiProcessing')}
                    </span>
                  </>
                ) : (
                  <Loader2
                    className="w-3 h-3 animate-spin text-fg-hint"
                    strokeWidth={2}
                  />
                )}
              </div>
            )}
            {localQuery ? (
              <ClearSearchButton
                inputRef={searchInputRef}
                onClear={handleClearSearch}
              />
            ) : searchBibleShortcut ? (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <KeyboardShortcutBadge shortcut={searchBibleShortcut} />
              </div>
            ) : null}
          </div>
          {aiSearchAvailable && (
            <button
              type="button"
              onClick={handleAISearch}
              disabled={!localQuery.trim() || aiSearchMutation.isPending}
              className={`h-9 w-9 shrink-0 rounded-lg transition-colors flex items-center justify-center ${
                isAISearchActive
                  ? 'bg-selected text-fg'
                  : 'text-fg-label hover:bg-hover hover:text-fg'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
              aria-label={t('search.aiSearchTooltip')}
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
          <button
            type="button"
            onClick={handleTextSearch}
            disabled={!localQuery.trim() || isSearching}
            className={`h-9 w-9 shrink-0 rounded-lg transition-colors flex items-center justify-center ${
              isTextSearchActive
                ? 'bg-selected text-fg'
                : 'text-fg-label hover:bg-hover hover:text-fg'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
            aria-label={t('search.fullTextSearchTooltip')}
          >
            <Search className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div className="lg:flex-1 overflow-hidden lg:overflow-y-auto lg:scrollbar-thin p-3">
        {isAISearchActive && aiSearchResults.length > 0 ? (
          <SearchResults
            results={aiSearchResults}
            type="ai"
            isLoading={false}
            onSelectResult={handleSelectSearchResult}
            getBookName={getBookName}
            focusedIndex={focusedResultIndex}
            verseMenuItems={verseMenuItems}
          />
        ) : isTextSearchActive ? (
          <SearchResults
            results={searchResults?.results || []}
            type={searchResults?.type || 'text'}
            isLoading={isSearching}
            onSelectResult={handleSelectSearchResult}
            getBookName={getBookName}
            focusedIndex={focusedResultIndex}
            verseMenuItems={verseMenuItems}
          />
        ) : state.level === 'books' ? (
          <BooksList
            books={books}
            isLoading={isLoadingBooks}
            onSelectBook={(bookId, bookName) => {
              if (onNavigateToBook) {
                onNavigateToBook(bookId, bookName)
              } else {
                selectBook(bookId, bookName)
              }
            }}
          />
        ) : state.level === 'chapters' ? (
          <ChaptersGrid
            chapters={chapters}
            isLoading={isLoadingChapters}
            onSelectChapter={(chapter) => {
              if (onNavigateToChapter && state.bookId && state.bookName) {
                onNavigateToChapter(state.bookId, state.bookName, chapter)
              } else {
                selectChapter(chapter)
              }
            }}
          />
        ) : (
          <VersesList
            bookId={state.bookId || 0}
            bookCode={bookCode}
            chapter={state.chapter || 0}
            chapters={infiniteChapters}
            presentedIndex={state.presentedIndex}
            searchedIndex={state.searchedIndex}
            isLoading={isLoadingVerses}
            selectedTranslations={selectedTranslations}
            onSelectVerse={onSelectVerse ? handleSelectVerse : undefined}
            onLoadPrevious={loadPrevious}
            onLoadNext={loadNext}
            canLoadPrevious={canLoadPrevious}
            canLoadNext={canLoadNext}
            isLoadingPrevious={isLoadingPrevious}
            isLoadingNext={isLoadingNext}
            verseMenuItems={verseMenuItems}
          />
        )}
      </div>
    </div>
  )
}

interface SearchResultsProps {
  results: BibleVerse[] | BibleSearchResult[] | AIBibleSearchResult[]
  type: 'reference' | 'text' | 'ai'
  isLoading: boolean
  onSelectResult: (result: BibleSearchResult) => void
  getBookName: (bookCode: string) => string | undefined
  focusedIndex?: number
  verseMenuItems?: (verse: VerseMenuTarget) => ContextMenuItem[]
}

function SearchResults({
  results,
  type,
  isLoading,
  onSelectResult,
  getBookName,
  focusedIndex = -1,
  verseMenuItems,
}: SearchResultsProps) {
  const { t } = useTranslation('bible')
  const focusedRef = useRef<HTMLButtonElement>(null)
  const resultMenu = useContextMenu('verse-context-menu')

  // Scroll focused result into view
  useEffectOnChange(() => {
    if (focusedIndex >= 0 && focusedRef.current) {
      smoothScrollIntoView(focusedRef.current, 'nearest')
    }
  }, [focusedIndex])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8 text-fg-hint">
        {t('search.searching')}
      </div>
    )
  }

  if (results.length === 0) {
    return (
      <div className="flex min-h-full flex-col">
        <EmptyState icon={SearchX} title={t('search.noResults')} />
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Back, in the page's bar, clears the search, as its × does. */}
      <div className="flex items-center justify-end mb-3">
        <span className="text-sm text-fg-hint">
          {t('search.resultsCount', { count: results.length })}
        </span>
      </div>
      <div className="space-y-1">
        {results.map((result, index) => {
          const isSearchResult = type === 'text' || type === 'ai'
          const searchResult = result as BibleSearchResult
          const aiResult = result as AIBibleSearchResult
          const verse = result as BibleVerse
          const isFocused = index === focusedIndex

          // Get localized book name, fall back to original book name
          const bookCode = isSearchResult
            ? searchResult.bookCode
            : verse.bookCode
          const localizedBookName =
            getBookName(bookCode) ||
            (isSearchResult ? searchResult.bookName : verse.bookName)

          // Format reference with localized book name
          const reference = isSearchResult
            ? `${localizedBookName} ${searchResult.chapter}:${searchResult.verse}`
            : `${localizedBookName} ${verse.chapter}:${verse.verse}`

          return (
            <button
              key={result.id}
              ref={isFocused ? focusedRef : undefined}
              type="button"
              data-testid="bible-search-result"
              {...(verseMenuItems
                ? resultMenu.triggerProps(() => ({
                    label: reference,
                    items: [
                      {
                        id: 'open',
                        label: t('contextMenu.open'),
                        icon: <BookOpen strokeWidth={1.5} />,
                        shortcut: 'Enter',
                        onSelect: () => onSelectResult(searchResult),
                        testId: 'verse-menu-open',
                      },
                      ...verseMenuItems(result),
                    ],
                  }))
                : {})}
              onClick={() => onSelectResult(searchResult)}
              className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                isFocused ? 'bg-selected' : 'hover:bg-hover'
              }`}
            >
              <div className="flex items-center gap-2 mb-0.5">
                <span
                  data-testid="bible-search-result-reference"
                  className="text-xs font-medium text-fg"
                >
                  {reference}
                </span>
                {type === 'ai' && aiResult.aiRelevanceScore !== undefined && (
                  <span className="flex items-center gap-0.5 text-xs font-medium text-fg">
                    <Sparkles className="w-3 h-3" strokeWidth={2} />
                    {aiResult.aiRelevanceScore}%
                  </span>
                )}
              </div>
              <div className="text-sm text-fg-body">
                <HighlightedText
                  text={
                    isSearchResult ? searchResult.highlightedText : verse.text
                  }
                />
              </div>
            </button>
          )
        })}
      </div>
      {resultMenu.element}
    </div>
  )
}
