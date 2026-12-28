import {
  ChevronDown,
  ChevronUp,
  Loader2,
  LocateFixed,
  MonitorPlay,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useCanPresent } from '~/features/presentation/hooks/useCanPresent'
import { useFontScale } from '~/hooks/useFontScale'
import { FontSizeButtons } from '~/ui/button'
import {
  type ContextMenuContent,
  type ContextMenuItem,
  isContextMenuKey,
  useContextMenu,
} from '~/ui/menu'
import { getScrollContainer } from '~/ui/scroll/getScrollContainer'
import { getVisibleScrollArea } from '~/ui/scroll/getVisibleScrollArea'
import { smoothScrollIntoView } from '~/ui/scroll/smoothScrollIntoView'
import { smoothScrollTo } from '~/ui/scroll/smoothScrollTo'
import { MultiTranslationVerse } from './MultiTranslationVerse'
import { useLocalizedBookNames } from '../hooks'
import type { ChapterData } from '../hooks/useInfiniteChapters'
import { useMultiTranslationVerse } from '../hooks/useMultiTranslationVerse'
import type { VerseMenuTarget } from '../hooks/useVerseMenuItems'
import type { BibleTranslation, BibleVerse } from '../types'

interface VersesListProps {
  bookId: number
  bookCode: string
  chapter: number
  chapters: ChapterData[]
  presentedIndex: number | null
  searchedIndex: number | null
  isLoading: boolean
  selectedTranslations: BibleTranslation[]
  /** Picks a verse; without it the verses are only read. */
  onSelectVerse?: (
    index: number,
    chapter?: number,
    bookId?: number,
    bookName?: string,
  ) => void
  onLoadPrevious: () => void
  onLoadNext: () => void
  canLoadPrevious: boolean
  canLoadNext: boolean
  isLoadingPrevious: boolean
  isLoadingNext: boolean
  /** Rows a verse's right-click menu adds after "Show on screen". */
  verseMenuItems?: (verse: VerseMenuTarget) => ContextMenuItem[]
}

// The verses' own size, Tailwind's `text-base`, scaled per device.
const VERSE_FONT_BASE_REM = 1
const VERSE_FONT_SCALE_KEY = 'bible-verses-font-scale'

export function VersesList({
  bookId,
  bookCode,
  chapter,
  chapters,
  presentedIndex,
  searchedIndex,
  isLoading,
  selectedTranslations,
  onSelectVerse,
  onLoadPrevious,
  onLoadNext,
  canLoadPrevious,
  canLoadNext,
  isLoadingPrevious,
  isLoadingNext,
  verseMenuItems,
}: VersesListProps) {
  const { t } = useTranslation('bible')
  // The verse text, sized by the A↓/A↑ buttons like the song lyrics.
  const fontScale = useFontScale(VERSE_FONT_SCALE_KEY, VERSE_FONT_BASE_REM)
  const highlightedRef = useRef<HTMLElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const topSentinelRef = useRef<HTMLDivElement>(null)
  const bottomSentinelRef = useRef<HTMLDivElement>(null)
  // Ref to the first verse of the current chapter (for scrolling when no verse is selected)
  const currentChapterFirstVerseRef = useRef<HTMLElement>(null)
  // Track if infinite scroll observers should be active (requires user scroll)
  const [isInfiniteScrollReady, setIsInfiniteScrollReady] = useState(false)
  // Track the current chapter key to detect chapter changes
  const chapterKeyRef = useRef(`${bookId}-${chapter}`)
  // Track if user has scrolled (to enable infinite scroll)
  const hasUserScrolledRef = useRef(false)
  // Track whether the user has taken manual control of the scroll position.
  // While true, the auto-scroll below stands down so it never fights an
  // in-progress gesture. Picking a new target hands control back to it.
  const userTookOverScrollRef = useRef(false)
  // The list's first placement lands at once (it has not been seen yet, so
  // there is nothing to animate from); every move after that animates.
  const hasPlacedListRef = useRef(false)
  // Track previous chapters count for scroll position preservation
  const prevChaptersCountRef = useRef(chapters.length)
  const scrollPreservationRef = useRef<{
    scrollTop: number
    scrollHeight: number
  } | null>(null)
  const { getBookName } = useLocalizedBookNames()

  // Get the current chapter's verses for multi-translation lookup
  const currentChapterData = chapters.find(
    (ch) => ch.bookId === bookId && ch.chapter === chapter,
  )
  const currentVerses = currentChapterData?.verses || []

  // Get the presented verse number for multi-translation lookup
  const presentedVerseNumber =
    presentedIndex !== null ? currentVerses[presentedIndex]?.verse : undefined

  // Fetch the same verse from all other selected translations
  const otherTranslations = selectedTranslations.slice(1)
  const { results: multiTranslationResults, isLoading: isLoadingMulti } =
    useMultiTranslationVerse(
      otherTranslations,
      bookCode,
      chapter,
      presentedVerseNumber,
    )

  // Scroll to the highlighted verse
  const scrollTargetIndex = searchedIndex ?? presentedIndex
  const versesKey = currentVerses[0]?.id
  const currentChapterKey = `${bookId}-${chapter}`

  // Reset infinite scroll state when chapter changes
  useEffect(() => {
    if (chapterKeyRef.current !== currentChapterKey) {
      chapterKeyRef.current = currentChapterKey
      setIsInfiniteScrollReady(false)
      hasUserScrolledRef.current = false
      prevChaptersCountRef.current = chapters.length
      scrollPreservationRef.current = null
    }
  }, [currentChapterKey, chapters.length])

  // Preserve scroll position when previous chapters are loaded
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const currentCount = chapters.length
    const prevCount = prevChaptersCountRef.current

    // Check if new chapters were prepended (count increased and we have preserved scroll data)
    if (currentCount > prevCount && scrollPreservationRef.current) {
      const { scrollTop, scrollHeight: prevScrollHeight } =
        scrollPreservationRef.current
      const newScrollHeight = container.scrollHeight
      const heightDiff = newScrollHeight - prevScrollHeight

      // Adjust scroll position to maintain visual position
      container.scrollTop = scrollTop + heightDiff
      scrollPreservationRef.current = null
    }

    prevChaptersCountRef.current = currentCount
  }, [chapters.length])

  // Listen for user scroll to enable infinite scroll
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleScroll = () => {
      if (!hasUserScrolledRef.current) {
        hasUserScrolledRef.current = true
        // Small delay to ensure scroll position is stable
        setTimeout(() => {
          setIsInfiniteScrollReady(true)
        }, 100)
      }
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => container.removeEventListener('scroll', handleScroll)
  }, [])

  // Hand scroll ownership to the user on any genuine input gesture. We listen
  // for input events rather than 'scroll' because a scroll event is emitted
  // identically for our own scrollTop writes below, so it cannot tell a user
  // gesture apart from the auto-scroll's own output. 'touchmove' (not
  // 'touchstart') and 'pointerdown' keep taps on a verse from counting as
  // scroll intent while still catching drags of the scrollbar.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const takeOverScroll = () => {
      userTookOverScrollRef.current = true
    }

    const gestures = ['wheel', 'touchmove', 'keydown'] as const
    for (const gesture of gestures) {
      container.addEventListener(gesture, takeOverScroll, { passive: true })
    }
    // A press anywhere: Hide takes the phone's live bar away, and centering
    // again in the taller page would slide the list.
    document.addEventListener('pointerdown', takeOverScroll, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', takeOverScroll)
      for (const gesture of gestures) {
        container.removeEventListener(gesture, takeOverScroll)
      }
    }
  }, [])

  // Scroll to highlighted verse or first verse of current chapter. Runs as a
  // layout effect so the scroll happens synchronously before paint, then keeps
  // retrying for ~5s to survive the case where the new chapter's verses arrive
  // after the first attempt (chapter cross can re-mount the highlighted button
  // multiple times as the infinite-scroll window updates).
  const placedTargetRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    // The page kept while hidden is back: its list stays where it was left.
    const target = `${scrollTargetIndex}|${versesKey}|${currentChapterKey}`
    if (hasPlacedListRef.current && placedTargetRef.current === target) return
    placedTargetRef.current = target

    // A genuinely new target (verse selected, chapter crossed, verses arrived)
    // means the auto-scroll owns the scroll position again, even if the user
    // had scrolled away from the previous target.
    userTookOverScrollRef.current = false

    const rafIds: number[] = []
    let timeoutId: ReturnType<typeof setTimeout> | null = null
    let cancelled = false

    // The list's own box on a desktop; on a phone the list grows with its
    // verses and the page scrolls, so the page is what has to move.
    const scroller = () =>
      containerRef.current ? getScrollContainer(containerRef.current) : null

    const isInView = (el: HTMLElement) => {
      const container = scroller()
      if (!container) return false
      const c = getVisibleScrollArea(container)
      const r = el.getBoundingClientRect()
      return r.top >= c.top - 1 && r.bottom <= c.bottom + 1
    }

    const animate = hasPlacedListRef.current

    // Moves by a distance measured from bounding rects (again on every frame
    // while animating). scrollIntoView() can silently no-op when the verse list
    // re-mounts mid-chapter-cross, and offsetTop math fails when an
    // intermediate ancestor (e.g., a chapter wrapper) is positioned and breaks
    // the offsetParent chain.
    const scrollBy = (
      distance: (area: ReturnType<typeof getVisibleScrollArea>) => number,
    ) => {
      const container = scroller()
      if (!container) return
      const target = () =>
        container.scrollTop + distance(getVisibleScrollArea(container))
      if (animate) smoothScrollTo(container, target)
      else container.scrollTop = target()
      hasPlacedListRef.current = true
    }

    // The rows are looked up again on every measure: crossing a chapter can
    // re-mount them mid-scroll, and a detached row measures as all zeros.
    const scrollHighlightedToCenter = () =>
      scrollBy((area) => {
        const el = highlightedRef.current
        if (!el) return 0
        const eRect = el.getBoundingClientRect()
        return eRect.top - area.top - area.height / 2 + eRect.height / 2
      })

    const chapterGroupOf = (verse: HTMLElement | null) =>
      verse?.closest<HTMLElement>('[data-chapter-group]') ?? null

    const scrollChapterToStart = () =>
      scrollBy((area) => {
        const group = chapterGroupOf(currentChapterFirstVerseRef.current)
        return group ? group.getBoundingClientRect().top - area.top : 0
      })

    const scrollToTarget = () => {
      if (cancelled || !containerRef.current) return false

      if (scrollTargetIndex !== null && highlightedRef.current) {
        scrollHighlightedToCenter()
        return isInView(highlightedRef.current)
      }
      const verseElement = currentChapterFirstVerseRef.current
      if (verseElement && chapterGroupOf(verseElement)) {
        scrollChapterToStart()
        return isInView(verseElement)
      }
      return false
    }

    // Scroll on every attempt for the full window. We can't stop early on
    // isInView because subsequent layout shifts (a sibling chapter finishing
    // its query) can push the verse off-screen again after we declared
    // success. Total budget ~3s, scrolling roughly every 150ms. The user
    // taking over is the one condition that ends the window early — otherwise
    // every remaining attempt yanks the list back mid-gesture.
    const scheduleAttempt = (attemptsLeft: number, delayMs: number) => {
      const raf = requestAnimationFrame(() => {
        if (cancelled || userTookOverScrollRef.current) return
        scrollToTarget()
        if (attemptsLeft <= 0) return
        timeoutId = setTimeout(
          () => scheduleAttempt(attemptsLeft - 1, delayMs),
          delayMs,
        )
      })
      rafIds.push(raf)
    }

    rafIds.push(requestAnimationFrame(() => scheduleAttempt(20, 150)))

    return () => {
      cancelled = true
      for (const id of rafIds) cancelAnimationFrame(id)
      if (timeoutId !== null) clearTimeout(timeoutId)
    }
    // `chapters` is deliberately not a dependency: useQueries hands back a new
    // array reference on nearly every render (including the re-render the
    // scroll listener above causes), which restarted this ~3s re-centering
    // window mid-scroll and warped the list back to the selected verse.
    // versesKey and currentChapterKey already cover every change to the
    // current chapter's own verses; a sibling chapter's late layout shift is
    // handled by the retry window rather than by re-running the effect.
  }, [scrollTargetIndex, versesKey, currentChapterKey])

  // IntersectionObserver for infinite scroll - load previous chapters
  useEffect(() => {
    // Don't set up observers until initial render is complete
    if (!isInfiniteScrollReady) return
    if (!topSentinelRef.current || !containerRef.current) return

    const container = containerRef.current
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          canLoadPrevious &&
          !isLoadingPrevious
        ) {
          // Save scroll position before loading previous chapters
          scrollPreservationRef.current = {
            scrollTop: container.scrollTop,
            scrollHeight: container.scrollHeight,
          }
          onLoadPrevious()
        }
      },
      {
        root: container,
        rootMargin: '100px 0px 0px 0px',
        threshold: 0,
      },
    )

    observer.observe(topSentinelRef.current)
    return () => observer.disconnect()
  }, [
    isInfiniteScrollReady,
    canLoadPrevious,
    isLoadingPrevious,
    onLoadPrevious,
  ])

  // IntersectionObserver for infinite scroll - load next chapters
  useEffect(() => {
    // Don't set up observers until initial render is complete
    if (!isInfiniteScrollReady) return
    if (!bottomSentinelRef.current || !containerRef.current) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && canLoadNext && !isLoadingNext) {
          onLoadNext()
        }
      },
      {
        root: containerRef.current,
        rootMargin: '0px 0px 100px 0px',
        threshold: 0,
      },
    )

    observer.observe(bottomSentinelRef.current)
    return () => observer.disconnect()
  }, [isInfiniteScrollReady, canLoadNext, isLoadingNext, onLoadNext])

  const handleVerseClick = useCallback(
    (
      verseIndex: number,
      chapterNum: number,
      verseBookId: number,
      verseBookName: string,
    ) => {
      if (!onSelectVerse) return
      if (chapterNum === chapter && verseBookId === bookId) {
        onSelectVerse(verseIndex)
      } else {
        onSelectVerse(verseIndex, chapterNum, verseBookId, verseBookName)
      }
    },
    [chapter, bookId, onSelectVerse],
  )

  const verseMenu = useContextMenu('verse-context-menu')
  // A verse nobody may pick is text, not a button.
  const Row = onSelectVerse ? 'button' : 'div'
  const canPresent = useCanPresent()

  const getVerseMenu = useCallback(
    (
      verse: BibleVerse,
      verseIndex: number,
      chapterData: ChapterData,
    ): ContextMenuContent => ({
      label: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
      items: [
        ...(canPresent
          ? [
              {
                id: 'present',
                label: t('contextMenu.present'),
                icon: <MonitorPlay strokeWidth={1.5} />,
                shortcut: 'Enter',
                onSelect: () =>
                  handleVerseClick(
                    verseIndex,
                    chapterData.chapter,
                    chapterData.bookId,
                    chapterData.bookName,
                  ),
                testId: 'verse-menu-present',
              },
            ]
          : []),
        ...(verseMenuItems?.(verse) ?? []),
      ],
    }),
    [t, canPresent, handleVerseClick, verseMenuItems],
  )

  // The Menu key (or Shift+F10) opens the menu of the verse the page has in
  // focus: verse rows take no keyboard focus, the page's arrows move it.
  useEffect(() => {
    if (!currentChapterData) return
    function handleKeyDown(event: KeyboardEvent) {
      if (!isContextMenuKey(event) || event.defaultPrevented) return
      // A dialog open over the page keeps its keys.
      if (event.target instanceof Element && event.target.closest('dialog'))
        return
      const index = presentedIndex ?? searchedIndex
      const verse = index !== null ? currentVerses[index] : undefined
      const row = highlightedRef.current
      if (!verse || index === null || !row || !currentChapterData) return
      event.preventDefault()
      verseMenu.openFor(row, getVerseMenu(verse, index, currentChapterData))
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [
    currentChapterData,
    currentVerses,
    presentedIndex,
    searchedIndex,
    verseMenu.openFor,
    getVerseMenu,
  ])

  if (isLoading && chapters.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-fg" />
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* As over the song's verses: the text size left, the way to the
          verse on screen right; the way back is in the page's bar. */}
      <div className="flex items-center justify-between mb-3">
        <FontSizeButtons fontScale={fontScale} testIdPrefix="bible-font" />
        {presentedIndex !== null && (
          <button
            type="button"
            onClick={() => {
              if (highlightedRef.current) {
                smoothScrollIntoView(highlightedRef.current, 'center')
              }
            }}
            className="p-1.5 rounded-md text-fg-label hover:bg-hover hover:text-fg transition-colors"
            aria-label={t('navigation.scrollToVerse')}
          >
            <LocateFixed size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>

      <div
        ref={containerRef}
        data-testid="bible-verses-scroll"
        className="flex-1 min-h-0 overflow-y-auto lg:scrollbar-thin px-1 pb-1"
      >
        {/* Mobile: load previous button */}
        {canLoadPrevious && (
          <button
            type="button"
            onClick={onLoadPrevious}
            disabled={isLoadingPrevious}
            className="w-full flex items-center justify-center gap-2 py-2 mb-2 text-sm text-fg hover:bg-hover rounded-lg transition-colors lg:hidden disabled:opacity-50"
          >
            {isLoadingPrevious ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <ChevronUp size={16} strokeWidth={1.5} />
            )}
            {t('navigation.loadPrevious')}
          </button>
        )}
        {/* Desktop: invisible sentinel for infinite scroll */}
        <div
          ref={topSentinelRef}
          className="hidden lg:flex h-8 items-center justify-center"
        >
          {isLoadingPrevious && (
            <Loader2
              className="w-4 h-4 animate-spin text-fg-hint"
              strokeWidth={1.5}
            />
          )}
        </div>

        {chapters.map((chapterData) => {
          const groupLocalizedBookName =
            getBookName(chapterData.bookCode) || chapterData.bookName
          const label = `${groupLocalizedBookName} ${chapterData.chapter}`
          const isCurrentChapter =
            chapterData.bookId === bookId && chapterData.chapter === chapter

          if (chapterData.isLoading) {
            return (
              <div
                key={`${chapterData.bookId}-${chapterData.chapter}`}
                data-chapter-group
                className="pb-4"
              >
                <div className="sticky top-0 z-10 -mx-1 px-4 py-1.5 bg-panel">
                  <span className="text-sm font-bold text-fg">{label}</span>
                </div>
                <div className="flex items-center justify-center py-8">
                  <Loader2
                    className="w-5 h-5 animate-spin text-fg-hint"
                    strokeWidth={1.5}
                  />
                </div>
              </div>
            )
          }

          return (
            <div
              key={`${chapterData.bookId}-${chapterData.chapter}`}
              data-chapter-group
              className="pb-4"
            >
              {/* Sticky chapter label */}
              <div className="sticky top-0 z-10 -mx-1 px-4 py-1.5 bg-panel">
                <span className="text-sm font-bold text-fg">{label}</span>
              </div>

              <div className="space-y-1">
                {chapterData.verses.map((verse, verseIndex) => {
                  const isPresented =
                    isCurrentChapter && verseIndex === presentedIndex
                  const isSearched =
                    isCurrentChapter &&
                    verseIndex === searchedIndex &&
                    !isPresented
                  const isHighlighted = isPresented || isSearched

                  const getButtonClass = () => {
                    if (isPresented) {
                      return 'bg-live-tint ring-1 ring-inset ring-live'
                    }
                    if (isSearched) {
                      return 'bg-selected'
                    }
                    return onSelectVerse ? 'hover:bg-hover' : ''
                  }

                  const getVerseNumberClass = () => {
                    if (isPresented) {
                      return 'text-live'
                    }
                    if (isSearched) {
                      return 'text-fg'
                    }
                    return 'text-fg-hint'
                  }

                  const getTextClass = () => {
                    if (isPresented) {
                      return 'text-fg'
                    }
                    if (isSearched) {
                      return 'text-fg'
                    }
                    return 'text-fg-body'
                  }

                  // Track first verse of current chapter for scroll targeting
                  const isFirstVerseOfCurrentChapter =
                    isCurrentChapter && verseIndex === 0

                  // Determine which ref to use
                  const getButtonRef = () => {
                    if (isHighlighted) return highlightedRef
                    if (isFirstVerseOfCurrentChapter)
                      return currentChapterFirstVerseRef
                    return null
                  }

                  return (
                    <div key={verse.id}>
                      <Row
                        ref={
                          getButtonRef() as React.Ref<
                            HTMLButtonElement & HTMLDivElement
                          >
                        }
                        type={onSelectVerse ? 'button' : undefined}
                        data-verse={verse.verse}
                        data-testid="bible-verse-row"
                        tabIndex={-1}
                        {...(verseMenuItems
                          ? verseMenu.triggerProps(() =>
                              getVerseMenu(verse, verseIndex, chapterData),
                            )
                          : {})}
                        onClick={
                          onSelectVerse
                            ? () =>
                                handleVerseClick(
                                  verseIndex,
                                  chapterData.chapter,
                                  chapterData.bookId,
                                  chapterData.bookName,
                                )
                            : undefined
                        }
                        style={fontScale.textStyle}
                        className={`block w-full text-left px-3 py-2 rounded-lg outline-none transition-colors [-webkit-touch-callout:none] ${getButtonClass()}`}
                      >
                        <span
                          className={`font-semibold mr-2 ${getVerseNumberClass()}`}
                        >
                          {verse.verse}
                        </span>
                        <span className={getTextClass()}>{verse.text}</span>
                      </Row>
                      {isPresented && otherTranslations.length > 0 && (
                        <MultiTranslationVerse
                          results={multiTranslationResults}
                          isLoading={isLoadingMulti}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        {/* Desktop: invisible sentinel for infinite scroll */}
        <div
          ref={bottomSentinelRef}
          className="hidden lg:flex h-8 items-center justify-center"
        >
          {isLoadingNext && (
            <Loader2
              className="w-4 h-4 animate-spin text-fg-hint"
              strokeWidth={1.5}
            />
          )}
        </div>
        {/* Mobile: load next button */}
        {canLoadNext && (
          <button
            type="button"
            onClick={onLoadNext}
            disabled={isLoadingNext}
            className="w-full flex items-center justify-center gap-2 py-2 mt-2 text-sm text-fg hover:bg-hover rounded-lg transition-colors lg:hidden disabled:opacity-50"
          >
            {isLoadingNext ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <ChevronDown size={16} strokeWidth={1.5} />
            )}
            {t('navigation.loadNext')}
          </button>
        )}
      </div>
      {verseMenu.element}
    </div>
  )
}
