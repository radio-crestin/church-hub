import {
  createFileRoute,
  Link,
  useLocation,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { Book, CalendarPlus, Loader2, Settings } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type {
  BibleSearchResult,
  BibleVerse,
  VerseTarget,
} from '~/features/bible'
import {
  BibleBookmarksPanel,
  BibleControlPanel,
  BibleHistoryPanel,
  BibleNavigationPanel,
  formatVerseReference,
  getVerseByReference,
  useAddToHistory,
  useAutoPresentOnSelect,
  useBibleBookmarks,
  useBibleKeyboardShortcuts,
  useBibleNavigation,
  useBooks,
  useOwnVerseSends,
  usePresentWhenSelected,
  useSelectedBibleTranslations,
  useToggleVerseBookmark,
  useVerseMenuItems,
  useVerses,
  type VerseMenuTarget,
} from '~/features/bible'
import {
  bibleOpeningRedirect,
  reopeningState,
} from '~/features/bible/loaders/bibleOpeningRedirect'
import { warmBiblePage } from '~/features/bible/loaders/warmBiblePage'
import { BibleTopicsPanel } from '~/features/bible/topics'
import {
  type BibleLocation,
  bibleLocationName,
} from '~/features/bible/utils/bibleLocationName'
import { bibleParent } from '~/features/bible/utils/bibleParent'
import { getVerseSlideshow } from '~/features/bible/utils/getVerseSlideshow'
import { lastReadChapterSearch } from '~/features/bible/utils/lastReadChapterSearch'
import { presentedBibleTarget } from '~/features/bible/utils/presentedBibleTarget'
import {
  arrivedThroughHistory,
  usePageBack,
  usePageBefore,
} from '~/features/history-navigation'
import {
  useFocusSearchEvent,
  usePageShortcutEvent,
} from '~/features/keyboard-shortcuts/utils'
import { getBibleLastVisited, setBibleLastVisited } from '~/features/navigation'
import {
  OpenOnScreenButton,
  PhoneSlideControls,
  PhoneStage,
  useCanPresent,
  useCanSeeScreen,
  useClearSlide,
  useNavigateTemporary,
  useOpenOnScreenItem,
  usePresentationState,
  usePresentTemporaryBible,
  useShowSlide,
} from '~/features/presentation'
import {
  useSetSlideHighlights,
  useSlideHighlights,
} from '~/features/presentation/hooks/useSlideHighlights'
import type { TopicVerseSource } from '~/features/presentation/types'
import { hasScreenContent } from '~/features/presentation/utils/hasScreenContent'
import {
  PROPOSALS_PANEL_ID,
  ProposeButton,
  useProposalRole,
  useProposalsWorkspacePanel,
  verseProposeRequest,
} from '~/features/proposals'
import { useProposeMenuItem } from '~/features/proposals/hooks/useProposeMenuItem'
import type { ScheduleItem } from '~/features/schedules'
import {
  getSchedulePassageTarget,
  readSelectedScheduleId,
  ScheduleLiveItemPanel,
  SchedulePanel,
  useAddItemToSchedule,
  useAddToProgramMenuItem,
  useScheduleFlatNavigation,
  useSelectedScheduleId,
} from '~/features/schedules'
import { LibraryStuck, useLibraryLoading } from '~/features/sync'
import type { WorkspaceLayout, WorkspacePanel } from '~/features/workspace'
import {
  SIDE_PANEL_MAX_WIDTH,
  useEditLayoutAction,
  Workspace,
} from '~/features/workspace'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { useIsPhone } from '~/hooks/useIsPhone'
import { useOnPageReturn } from '~/hooks/useOnPageReturn'
import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { BackButton, HeaderBookmarkButton } from '~/ui/button'
import type { ActionMenuItem } from '~/ui/menu'
import { ActionMenu } from '~/ui/menu'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { useHasPermission } from '~/ui/PermissionGate'
import { PageHeader } from '~/ui/page'
import { useToast } from '~/ui/toast'

/**
 * The Bible page opens as navigation | control panel | the Istoric / Marcaje /
 * Propuneri / Teme / Programe stack. Everything after that is the operator's to rearrange.
 */
const BIBLE_WORKSPACE_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-1', panelIds: ['navigation'] },
    { id: 'col-2', panelIds: ['control'] },
    {
      id: 'col-3',
      panelIds: [
        'history',
        'bookmarks',
        PROPOSALS_PANEL_ID,
        'topics',
        'programs',
      ],
    },
  ],
}

interface BibleSearchParams {
  reset?: number
  focus?: boolean
  book?: number
  bookName?: string
  chapter?: number
  verse?: number
  q?: string
  /** When true, only selects the verse without presenting it (from search result click) */
  select?: boolean
}

/** A passage's address: the book by id too, where it is known. */
type PassageSearch = Pick<
  BibleSearchParams,
  'book' | 'bookName' | 'chapter' | 'verse' | 'select'
>

export const Route = createFileRoute('/bible/')({
  component: BiblePage,
  // Opened from elsewhere without a verse: straight to the chapter last
  // read. Inside the Bible, and gone back to, a bare address is the books.
  beforeLoad: ({ search, cause, location }) => {
    if (cause === 'stay') return
    if (location.state.isSearchBehind || arrivedThroughHistory()) return
    if (search.q || search.book || search.chapter !== undefined) return
    return bibleOpeningRedirect()
  },
  loaderDeps: ({ search }) => ({ book: search.book, chapter: search.chapter }),
  loader: ({ deps }) => warmBiblePage(deps),
  validateSearch: (search: Record<string, unknown>): BibleSearchParams => ({
    reset:
      typeof search.reset === 'number'
        ? search.reset
        : typeof search.reset === 'string'
          ? parseInt(search.reset, 10) || undefined
          : undefined,
    focus: search.focus === true || search.focus === 'true',
    book:
      typeof search.book === 'number'
        ? search.book
        : typeof search.book === 'string'
          ? parseInt(search.book, 10) || undefined
          : undefined,
    bookName: typeof search.bookName === 'string' ? search.bookName : undefined,
    chapter:
      typeof search.chapter === 'number'
        ? search.chapter
        : typeof search.chapter === 'string'
          ? parseInt(search.chapter, 10) || undefined
          : undefined,
    verse:
      typeof search.verse === 'number'
        ? search.verse
        : typeof search.verse === 'string'
          ? parseInt(search.verse, 10) || undefined
          : undefined,
    q: typeof search.q === 'string' ? search.q : undefined,
    select:
      search.select === true || search.select === 'true' ? true : undefined,
  }),
})

function BiblePage() {
  const { t } = useTranslation('bible')
  const { t: tSchedules } = useTranslation('schedules')
  const { t: tProposals } = useTranslation('proposals')
  const { showToast } = useToast()
  const navigate = useNavigate()
  const {
    reset,
    focus,
    book: urlBookId,
    bookName: urlBookName,
    chapter: urlChapter,
    verse: urlVerse,
    q: urlSearchQuery,
    select: urlSelectOnly,
  } = useSearch({ from: '/bible/' })
  const [focusTrigger, setFocusTrigger] = useState(0)

  // Listen for focus events from keyboard shortcuts when already on this route
  useFocusSearchEvent(
    '/bible',
    useCallback(() => {
      setFocusTrigger((prev) => prev + 1)
    }, []),
  )

  // Each step of the way (a book, a chapter) is one page of the history: a
  // chapter picked from another one takes its place, so Back goes to the search
  // or the books, not through every passage read. Asked of the router: a typed
  // reference moves on ("Io", "Ioan 3") before the page shows the last step.
  const router = useRouter()
  const isOpen = useCallback(
    (step: 'bookName' | 'chapter') =>
      new URLSearchParams(router.latestLocation.searchStr).has(step),
    [router],
  )
  const openBook = useCallback(
    (book: number, bookName: string) => {
      navigate({
        to: '/bible',
        search: { book, bookName },
        replace: isOpen('bookName'),
      })
    },
    [navigate, isOpen],
  )
  const openPassage = useCallback(
    (search: PassageSearch) => {
      navigate({ to: '/bible', search, replace: isOpen('chapter') })
    },
    [navigate, isOpen],
  )

  const {
    selectedTranslations,
    primaryTranslation,
    secondaryTranslation,
    translations,
    isLoading: translationsLoading,
  } = useSelectedBibleTranslations()
  const libraryLoading = useLibraryLoading()
  const { data: primaryBooks = [] } = useBooks(primaryTranslation?.id)
  const presentTemporaryBible = usePresentTemporaryBible()
  // Who only follows the screens (Worship team) reads the verses, no more;
  // who may not see them (Public) gets no preview of them either.
  const canPresent = useCanPresent()
  const canSeeScreen = useCanSeeScreen()
  const canAddToProgram = useHasPermission('programs.edit')
  const clearSlide = useClearSlide()
  const showSlide = useShowSlide()
  const navigateTemporary = useNavigateTemporary()
  const addToHistory = useAddToHistory()
  const addItemToSchedule = useAddItemToSchedule()
  const { data: bibleBookmarks = [] } = useBibleBookmarks()
  const verseBookmark = useToggleVerseBookmark()
  const { data: slideHighlights } = useSlideHighlights()
  const setSlideHighlights = useSetSlideHighlights()
  /**
   * Read through refs inside presentVerseToScreen. Both change identity often -
   * the highlights query refetches on a 10s interval - and putting them in that
   * callback's deps would rebuild it constantly, re-running every effect that
   * depends on it and disturbing the chapter-boundary scroll behaviour those
   * effects are carefully tuned for.
   */
  const slideHighlightsRef = useRef(slideHighlights)
  slideHighlightsRef.current = slideHighlights
  const bibleBookmarksRef = useRef(bibleBookmarks)
  bibleBookmarksRef.current = bibleBookmarks
  const setSlideHighlightsRef = useRef(setSlideHighlights)
  setSlideHighlightsRef.current = setSlideHighlights

  // Istoric, Marcaje, Teme and Programe (and Propuneri, in its own hook) are
  // independently collapsible; each remembers its state per device. Where
  // they sit is the workspace's job.
  const [historyOpen, setHistoryOpen] = usePersistedBoolean(
    'bible:history-open',
    true,
  )
  const [bookmarksOpen, setBookmarksOpen] = usePersistedBoolean(
    'bible:bookmarks-open',
    false,
  )
  const [topicsOpen, setTopicsOpen] = usePersistedBoolean(
    'bible:topics-open',
    false,
  )
  const [programsOpen, setProgramsOpen] = usePersistedBoolean(
    'bible:programs-open',
    false,
  )
  const [isLargeScreen, setIsLargeScreen] = useState(false)
  const proposalsPanel = useProposalsWorkspacePanel('bible', isLargeScreen)
  // A phone shows no preview: what is live sits small in the bottom bar.
  const isPhone = useIsPhone()
  // On a phone the panels are tabs: picking a verse out of Istoric, Marcaje
  // or Programe opens it in the Bible tab.
  const [phoneTab, setPhoneTab] = useState('navigation')
  // Gone back to, the books stay: only an opened Bible reopens its chapter.
  const isSearchBehind = useLocation({
    select: ({ state }) => state.isSearchBehind === true,
  })
  const isReopened = useLocation({
    select: ({ state }) => state.isReopened === true,
  })
  const hasNavigatedOnOpen = useRef(isSearchBehind || arrivedThroughHistory())
  // Track when user is browsing away from presented verse (disables sync)
  const isBrowsingRef = useRef(false)
  // Track previous translations to detect changes for re-presentation
  const prevPrimaryTranslationIdRef = useRef<number | undefined>(undefined)
  const prevSecondaryTranslationIdRef = useRef<number | null | undefined>(
    undefined,
  )
  // Track screen size for responsive layout
  useEffect(() => {
    const checkScreenSize = () => {
      setIsLargeScreen(window.innerWidth >= 1024)
    }
    checkScreenSize()
    window.addEventListener('resize', checkScreenSize)
    return () => window.removeEventListener('resize', checkScreenSize)
  }, [])
  const prevChapterRef = useRef<{ bookId: number; chapter: number } | null>(
    null,
  )
  // Track previous server state to detect when SERVER changes (vs client navigation)
  const prevServerStateRef = useRef<{
    bookId: number
    chapter: number
    verseIndex: number
  } | null>(null)
  // Guard to prevent auto-present effect from re-firing after server-triggered chapter changes
  const serverNavigatedChapterRef = useRef(false)
  // The verses this page sent, so their late echoes never move its cursor back
  const { sendOwn, judge: judgeServerState, untilLanded } = useOwnVerseSends()

  // The chapter the address names, from the page's first frame
  const urlChapterTarget =
    urlBookId && urlBookName && urlChapter !== undefined
      ? {
          bookId: urlBookId,
          bookName: urlBookName,
          chapter: urlChapter,
          // A verse only selected (a search result) is placed once the
          // verses are in (see the fix effect below), since verse - 1 isn't
          // its index when a chapter's verses skip numbers.
          verseIndex:
            urlSelectOnly !== true && urlVerse !== undefined
              ? urlVerse - 1
              : undefined,
          selectOnly: urlSelectOnly === true,
        }
      : undefined
  const navigation = useBibleNavigation(
    primaryTranslation?.id,
    urlChapterTarget,
  )

  // Sync URL params to navigation state (enables browser back/forward)
  // Only run when URL params change (not on navigation state changes)
  const urlSyncRef = useRef<string | null>(null)
  useEffect(() => {
    // Create a key from URL params to detect actual URL changes
    const urlKey = `${urlSearchQuery ?? ''}-${urlBookId ?? ''}-${urlBookName ?? ''}-${urlChapter ?? ''}-${urlVerse ?? ''}-${urlSelectOnly ?? ''}`
    if (urlSyncRef.current === urlKey) {
      return // Skip if URL hasn't changed
    }
    urlSyncRef.current = urlKey

    // Derive level from URL params
    if (urlSearchQuery && !urlBookId && urlChapter === undefined) {
      // Search query only in URL (no book/chapter) - reset to books level and show search results
      // This handles going back from verse view to search results
      navigation.reset()
      navigation.setSearchQuery(urlSearchQuery)
    } else if (urlSearchQuery) {
      // Search query with book/chapter - just update search query
      navigation.setSearchQuery(urlSearchQuery)
    } else if (urlChapterTarget) {
      // Book + chapter in URL - verses level
      // When select=true (from search result click), only select the verse without presenting
      // Set browse mode to prevent server sync from overriding user's selection
      if (urlSelectOnly === true) {
        isBrowsingRef.current = true
      }
      navigation.navigateToChapter(urlChapterTarget)
    } else if (!urlBookId && urlBookName && urlChapter !== undefined) {
      // Book name + chapter in URL but no book ID - look up book ID from name
      const book = primaryBooks.find((b) => b.bookName === urlBookName)
      if (book) {
        navigation.navigateToChapter({
          bookId: book.id,
          bookName: urlBookName,
          chapter: urlChapter,
          verseIndex: urlVerse !== undefined ? urlVerse - 1 : undefined,
        })
      }
    } else if (urlBookId && urlBookName) {
      // Only book in URL - chapters level
      navigation.selectBook(urlBookId, urlBookName)
    } else {
      // No URL params - reset to books level
      navigation.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    urlBookId,
    urlBookName,
    urlChapter,
    urlVerse,
    urlSearchQuery,
    urlSelectOnly,
    primaryBooks,
  ])

  // Handle focus from keyboard shortcut - trigger focus on search input
  useEffect(() => {
    if (reset || focus) {
      // Clear the reset/focus param from URL, keep other params if just focusing
      navigate({
        to: '/bible',
        search: reset
          ? {}
          : {
              book: urlBookId,
              bookName: urlBookName,
              chapter: urlChapter,
              verse: urlVerse,
              q: urlSearchQuery,
              select: urlSelectOnly,
            },
        replace: true,
      })
      // Clear Bible search only if reset was triggered
      if (reset) {
        navigation.clearSearch()
      }
      // Trigger focus in BibleNavigationPanel after a short delay
      // to allow cascading state updates from clearSearch() to settle
      setTimeout(() => {
        setFocusTrigger((prev) => prev + 1)
      }, 50)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reset, focus, navigate])

  // Get presentation state to sync with current Bible item
  const { data: presentationState } = usePresentationState()

  // The Programe panel below owns the program selection. While the projector is
  // showing a step of THAT program, next/prev walks the program instead of the
  // open chapter — otherwise an operator running a service from this page would
  // fall out of the program the moment the passage ended.
  const selectedScheduleId = useSelectedScheduleId()
  const scheduleNav = useScheduleFlatNavigation({
    scheduleId: selectedScheduleId,
  })
  const isScheduleLive = scheduleNav.isScheduleLive

  /**
   * Whether a program step owns the main column right now.
   *
   * A service does not stop being a service because the next item is a hymn or
   * an announcement, so while the program is running this page lends its main
   * column to the step that is up — the same rail the song page uses, so the
   * operator reads the running order the same way wherever they are standing.
   * It hands the column back the moment the program stops.
   */
  const showsLiveProgramItem =
    isScheduleLive &&
    scheduleNav.flatItems[scheduleNav.currentFlatIndex] !== undefined

  // Fetch books for temporary content to get bookName
  const temporaryBibleTranslationId =
    presentationState?.temporaryContent?.type === 'bible'
      ? presentationState.temporaryContent.data.translationId
      : undefined
  // The verse on screen was presented from a topic: Next and Previous walk
  // the topic's passages (the server's navigation), not the chapter.
  const isTopicVerseLive =
    !presentationState?.isHidden &&
    presentationState?.temporaryContent?.type === 'bible' &&
    presentationState.temporaryContent.data.topic !== undefined
  const { data: temporaryBooks = [] } = useBooks(temporaryBibleTranslationId)

  // Extract primitive values from temporary content to avoid object reference comparisons
  const tempContentType = presentationState?.temporaryContent?.type
  const isSlideshowLive = getVerseSlideshow(presentationState) !== null
  const temporaryContent = presentationState?.temporaryContent

  const presentedTarget = useMemo(
    () => presentedBibleTarget(temporaryContent, primaryBooks),
    [temporaryContent, primaryBooks],
  )

  /** The live verse, as the page's URL names it (hidden counts as not live). */
  const verseOnScreen =
    presentedTarget && !(presentationState?.isHidden ?? true)
      ? presentedTarget
      : null

  // The presentation's version the page opened on. What was already on the
  // screen then is no move of the screen's: the page never jumps to it.
  const openedOnUpdateRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (openedOnUpdateRef.current === undefined && presentationState) {
      openedOnUpdateRef.current = presentationState.updatedAt
    }
  }, [presentationState])

  useOnPageReturn(() => {
    // Translations changed on another page: that one already showed the verse
    // in them, and coming back never changes the screen.
    prevPrimaryTranslationIdRef.current = undefined
    prevSecondaryTranslationIdRef.current = undefined
    // The screen went on to another chapter meanwhile: as on opening, the
    // page stays where it was left.
    const { bookId, chapter } = navigation.state
    const showsLiveChapter =
      presentedTarget?.bookId === bookId && presentedTarget?.chapter === chapter
    if (!showsLiveChapter) {
      openedOnUpdateRef.current = presentationState?.updatedAt
    }
  })

  // Opened without a verse in the URL (the sidebar, the phone tab, the key),
  // the page reopens the chapter last read here, in the same translation. The
  // verse on the screen never pulls it elsewhere: the header's "open what's on
  // screen" button goes there. When the chapter last read is the live one, it
  // opens at the live verse and keeps following the screen.
  useEffect(() => {
    if (hasNavigatedOnOpen.current) return
    if (!primaryTranslation) return
    hasNavigatedOnOpen.current = true
    if (urlSearchQuery || urlBookId || urlChapter !== undefined) return

    const search = lastReadChapterSearch(
      getBibleLastVisited(),
      primaryTranslation.id,
      verseOnScreen,
    )
    if (search) {
      navigate({
        to: '/bible',
        search,
        replace: true,
        state: reopeningState(),
      })
    }
  }, [
    navigate,
    primaryTranslation,
    urlSearchQuery,
    urlBookId,
    urlChapter,
    verseOnScreen,
  ])

  const serverChapter = presentedTarget?.chapter
  const serverBookId = presentedTarget?.bookId
  const serverVerseIndex = presentedTarget?.verseIndex
  const serverUpdatedAt = presentationState?.updatedAt

  // Sync navigation when server moves to a different chapter (e.g., via navigateTemporary)
  // Only sync if the presentation content matches the primary translation
  // IMPORTANT: Only sync when the SERVER state changes, not when the client navigates
  useEffect(() => {
    // Only sync after initial navigation has happened
    if (!hasNavigatedOnOpen.current) return

    // Skip sync when user is browsing (allows navigating away from presented verse)
    if (isBrowsingRef.current) return

    // Skip sync when user is actively searching (prevents fighting with useSmartSearch)
    if (navigation.state.searchQuery) return

    // Skip sync if no primary translation yet
    if (!primaryTranslation) return

    // Skip sync if the presentation content is from a different translation
    if (
      presentedTarget &&
      presentedTarget.translationId !== primaryTranslation.id
    ) {
      return
    }

    if (
      presentedTarget &&
      serverChapter !== undefined &&
      serverBookId !== undefined &&
      serverVerseIndex !== undefined &&
      serverUpdatedAt !== undefined
    ) {
      // Already on the screen when the page opened: no move to follow
      if (serverUpdatedAt === openedOnUpdateRef.current) {
        prevServerStateRef.current = {
          bookId: serverBookId,
          chapter: serverChapter,
          verseIndex: serverVerseIndex,
        }
        return
      }

      // A verse of the page's own still on its way: judged once it lands
      const verdict = judgeServerState(serverUpdatedAt)
      if (verdict === 'wait') return

      // Check if the SERVER state actually changed (not just client navigation)
      const prevServer = prevServerStateRef.current
      const serverChanged =
        !prevServer ||
        prevServer.bookId !== serverBookId ||
        prevServer.chapter !== serverChapter ||
        prevServer.verseIndex !== serverVerseIndex

      // Update the prev server state ref
      prevServerStateRef.current = {
        bookId: serverBookId,
        chapter: serverChapter,
        verseIndex: serverVerseIndex,
      }

      // Only sync if the SERVER state changed (e.g., via Next/Prev in presentation)
      // If the client navigated away, the server state hasn't changed, so we don't sync
      if (!serverChanged) {
        return
      }

      // The page's own verse coming back: its cursor is already there or past it
      if (verdict === 'stay') return

      const book =
        temporaryBooks.find((b) => b.id === serverBookId) ??
        primaryBooks.find((b) => b.id === serverBookId)

      // Check if the server moved to a different chapter than what we're showing
      const currentChapter = navigation.state.chapter
      const currentBookId = navigation.state.bookId

      if (
        book &&
        (currentChapter !== serverChapter || currentBookId !== serverBookId)
      ) {
        // Server moved to a different chapter, sync the UI
        // Set guard so auto-present effect skips redundant re-presentation
        serverNavigatedChapterRef.current = true
        if (isOpen('chapter')) {
          navigation.navigateToChapter({
            bookId: serverBookId,
            bookName: book.bookName,
            chapter: serverChapter,
            verseIndex: serverVerseIndex,
          })
        } else {
          // From the books: a page of its own, so Back returns to them.
          openPassage({
            book: serverBookId,
            bookName: book.bookName,
            chapter: serverChapter,
            verse: serverVerseIndex + 1,
          })
        }
      } else if (
        currentChapter === serverChapter &&
        currentBookId === serverBookId &&
        navigation.state.presentedIndex !== serverVerseIndex
      ) {
        // Same chapter but different verse, update the presented index
        navigation.presentVerse(serverVerseIndex)
      }
    }
  }, [
    presentedTarget,
    serverChapter,
    serverBookId,
    serverVerseIndex,
    serverUpdatedAt,
    judgeServerState,
    temporaryBooks,
    primaryBooks,
    navigation,
    primaryTranslation,
    isOpen,
    openPassage,
  ])

  // Re-present current verse when primary or secondary translation changes
  // This updates the screen preview to show the verse in the new translation(s)
  useEffect(() => {
    const prevPrimaryId = prevPrimaryTranslationIdRef.current
    const currentPrimaryId = primaryTranslation?.id
    const prevSecondaryId = prevSecondaryTranslationIdRef.current
    const currentSecondaryId = secondaryTranslation?.id ?? null

    // Skip if no primary translation yet
    if (!primaryTranslation) return

    // Update refs for next comparison
    prevPrimaryTranslationIdRef.current = currentPrimaryId
    prevSecondaryTranslationIdRef.current = currentSecondaryId

    // Skip if this is the first time we have a translation (initial load)
    if (prevPrimaryId === undefined) {
      return
    }

    // Check if either translation changed
    const primaryChanged = prevPrimaryId !== currentPrimaryId
    const secondaryChanged =
      prevSecondaryId !== undefined && prevSecondaryId !== currentSecondaryId

    // Skip if neither translation changed
    if (!primaryChanged && !secondaryChanged) return

    // Check if there's a Bible verse currently being presented
    if (presentationState?.temporaryContent?.type !== 'bible') {
      return
    }
    if (presentationState?.isHidden) {
      return
    }

    const tempData = presentationState.temporaryContent.data

    // Re-present the current verse in the new translation(s)
    const rePresentVerse = async () => {
      try {
        let verseId: number
        let verseText: string
        let bookName: string
        let translationId: number
        let bookId: number
        let bookCode: string
        let chapter: number
        let verse: number

        // If primary changed, fetch the new primary verse
        // If only secondary changed, reuse existing primary verse data
        if (primaryChanged) {
          const newVerse = await getVerseByReference(
            primaryTranslation.id,
            tempData.bookCode,
            tempData.chapter,
            tempData.currentVerseIndex + 1, // verseIndex is 0-based, verse number is 1-based
          )

          if (!newVerse) {
            return
          }

          verseId = newVerse.id
          verseText = newVerse.text
          bookName = newVerse.bookName
          translationId = newVerse.translationId
          bookId = newVerse.bookId
          bookCode = newVerse.bookCode
          chapter = newVerse.chapter
          verse = newVerse.verse
        } else {
          verseId = tempData.verseId
          verseText = tempData.text
          bookName = tempData.bookName
          translationId = tempData.translationId
          bookId = tempData.bookId
          bookCode = tempData.bookCode
          chapter = tempData.chapter
          verse = tempData.currentVerseIndex + 1
        }

        const reference = formatVerseReference(
          bookName,
          chapter,
          verse,
          primaryTranslation.abbreviation,
        )

        // Fetch secondary verse if secondary translation is selected
        let secondaryText: string | undefined
        let secondaryBookName: string | undefined
        let secondaryTranslationAbbreviation: string | undefined

        if (secondaryTranslation) {
          const secondaryVerse = await getVerseByReference(
            secondaryTranslation.id,
            bookCode,
            chapter,
            verse,
          )
          if (secondaryVerse) {
            secondaryText = secondaryVerse.text
            secondaryBookName = secondaryVerse.bookName
            secondaryTranslationAbbreviation = secondaryTranslation.abbreviation
          }
        } else {
        }

        // Present the verse with updated translation(s)
        await presentTemporaryBible.mutateAsync({
          verseId,
          reference,
          text: verseText,
          translationAbbreviation: primaryTranslation.abbreviation,
          bookName,
          translationId,
          bookId,
          bookCode,
          chapter,
          currentVerseIndex: tempData.currentVerseIndex,
          secondaryText,
          secondaryBookName,
          secondaryTranslationAbbreviation,
        })
      } catch (_error) {}
    }

    rePresentVerse()
  }, [
    primaryTranslation,
    secondaryTranslation,
    presentationState?.temporaryContent,
    presentationState?.isHidden,
    presentTemporaryBible,
  ])

  // Get verses for the current selection
  const { data: verses = [] } = useVerses(
    navigation.state.bookId,
    navigation.state.chapter,
  )

  // Set searchedIndex when navigating from search results (URL has select=true).
  // Computes the actual array index from the verse number after verses load,
  // correctly handling non-sequential verse numbers (where verse-1 !== array index).
  useEffectOnChange(() => {
    if (urlSelectOnly && urlVerse !== undefined && verses.length > 0) {
      const actualIndex = verses.findIndex((v) => v.verse === urlVerse)
      if (actualIndex !== -1) {
        navigation.setSearchedIndex(actualIndex)
      }
    }
  }, [urlSelectOnly, urlVerse, verses, navigation.setSearchedIndex])

  // Get current translation (the one being navigated)
  const currentTranslation = translations.find(
    (t) => t.id === navigation.state.translationId,
  )

  // --- Programe panel wiring -------------------------------------------------

  /** The verse the page has in focus — presented, or merely selected. */
  const focusedVerse = useMemo(() => {
    const index =
      navigation.state.presentedIndex ?? navigation.state.searchedIndex
    return index !== null && index >= 0 ? verses[index] : undefined
  }, [navigation.state.presentedIndex, navigation.state.searchedIndex, verses])

  const isCurrentVerseBookmarked =
    !!focusedVerse && verseBookmark.isBookmarked(focusedVerse.id)

  /**
   * The live highlights, but only when they actually belong to the verse in
   * focus. Highlights are character offsets kept in a single global row, so
   * once a different verse is on screen the same numbers point at the wrong
   * words - saving them then would attach someone else's marking to a verse.
   */
  const highlightsForFocusedVerse = useMemo(() => {
    // focusedVerse prefers presentedIndex, so a non-null one means the verse in
    // focus is the one on screen and the offsets line up with its text.
    if (navigation.state.presentedIndex === null) return []
    return slideHighlights ?? []
  }, [navigation.state.presentedIndex, slideHighlights])

  /**
   * The highlighting to save with a new bookmark of `verseId`: whatever is on
   * it right now, when it is the verse on screen. Live highlights are wiped
   * when the slide is hidden, so the bookmark keeping its own copy is the only
   * way that marking survives the service.
   */
  const styleRangesFor = useCallback(
    (verseId: number) =>
      verseId === focusedVerse?.id ? highlightsForFocusedVerse : [],
    [focusedVerse, highlightsForFocusedVerse],
  )

  /** Bookmarks the verse in focus, or clears it. */
  const handleToggleBookmark = useCallback(() => {
    if (!focusedVerse) return
    verseBookmark.toggle(focusedVerse.id, styleRangesFor(focusedVerse.id))
  }, [focusedVerse, verseBookmark, styleRangesFor])

  /** The verse the page has in focus, shaped for "add to program". */
  const candidatePassage = useMemo(() => {
    const index =
      navigation.state.presentedIndex ?? navigation.state.searchedIndex
    const verse = index !== null && index >= 0 ? verses[index] : undefined
    if (!verse || !currentTranslation) return null
    return {
      translationId: currentTranslation.id,
      translationAbbreviation: currentTranslation.abbreviation,
      bookCode: verse.bookCode,
      bookName: verse.bookName,
      startChapter: verse.chapter,
      startVerse: verse.verse,
      endChapter: verse.chapter,
      endVerse: verse.verse,
      label: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
    }
  }, [
    navigation.state.presentedIndex,
    navigation.state.searchedIndex,
    verses,
    currentTranslation,
  ])

  /** A verse's right-click menu gets the presentations to add it to. */
  const addToProgramItem = useAddToProgramMenuItem()
  const programMenuItems = useCallback(
    (verse: VerseMenuTarget) => {
      const translation = translations.find((t) => t.id === verse.translationId)
      if (!translation) return []
      const reference = `${verse.bookName} ${verse.chapter}:${verse.verse}`
      const item = addToProgramItem({
        input: {
          biblePassage: {
            translationId: translation.id,
            translationAbbreviation: translation.abbreviation,
            bookCode: verse.bookCode,
            bookName: verse.bookName,
            startChapter: verse.chapter,
            startVerse: verse.verse,
            endChapter: verse.chapter,
            endVerse: verse.verse,
          },
        },
        addedMessage: tSchedules('panel.verseAdded', { reference }),
      })
      return item ? [item] : []
    },
    [translations, addToProgramItem, tSchedules],
  )
  /** A verse's menu offers "Propose" to who may propose but not present. */
  const proposeItem = useProposeMenuItem()
  const verseExtraItems = useCallback(
    (verse: VerseMenuTarget) => {
      const propose = proposeItem(
        verseProposeRequest(verse, verse.translationId, verses),
      )
      return [...(propose ? [propose] : []), ...programMenuItems(verse)]
    },
    [proposeItem, verses, programMenuItems],
  )
  const verseMenuItems = useVerseMenuItems({
    styleRangesFor,
    extraItems: verseExtraItems,
  })
  // A proposer proposes the verse they picked, before the one on screen.
  const { canPropose } = useProposalRole()
  const proposedIndex = canPropose
    ? (navigation.state.searchedIndex ?? navigation.state.presentedIndex)
    : (navigation.state.presentedIndex ?? navigation.state.searchedIndex)
  const verseToPropose =
    proposedIndex !== null && proposedIndex >= 0
      ? verses[proposedIndex]
      : undefined
  const focusedVerseProposal =
    verseToPropose && currentTranslation
      ? verseProposeRequest(verseToPropose, currentTranslation.id, verses)
      : null

  /** Highlights the program row matching what is open right now. */
  const activePassageReference = candidatePassage?.label ?? null

  /**
   * Opens a program's passage at its exact verse.
   *
   * The passage carries no book id, so the book is resolved by name against the
   * operator's primary translation — the same fallback this route's own URL
   * handler uses.
   */
  const handleSelectSchedulePassage = useCallback(
    (item: ScheduleItem) => {
      const target = getSchedulePassageTarget(item)
      if (!target) return

      const book = primaryBooks.find((b) => b.bookName === target.bookName)

      isBrowsingRef.current = true
      setPhoneTab('navigation')
      openPassage({
        book: book?.id,
        bookName: target.bookName,
        chapter: target.chapter,
        verse: target.verse,
        select: true,
      })
    },
    [primaryBooks, navigate],
  )

  /**
   * Top-bar action: adds the verse currently open to the program the Programe
   * panel has selected. The panel owns that selection and persists it, so the
   * id is read at click time rather than mirrored into this component.
   */
  const handleAddCurrentVerseToProgram = useCallback(() => {
    const scheduleId = readSelectedScheduleId()
    if (!scheduleId || !candidatePassage) {
      showToast(tSchedules('panel.selectScheduleFirst'), 'error')
      return
    }
    const { label, ...biblePassage } = candidatePassage
    addItemToSchedule.mutate(
      { scheduleId, input: { biblePassage } },
      {
        onSuccess: () =>
          showToast(
            tSchedules('panel.verseAdded', { reference: label }),
            'success',
          ),
        onError: () => showToast(tSchedules('messages.error'), 'error'),
      },
    )
  }, [candidatePassage, addItemToSchedule, showToast, tSchedules])

  /** "Vezi si cantari" is on and a song row was clicked — jump to that song. */
  const handleSelectScheduleSong = useCallback(
    (songId: number) => {
      navigate({ to: '/songs/$songId', params: { songId: String(songId) } })
    },
    [navigate],
  )

  // Handle verse presentation to screen (API call)
  const presentVerseToScreen = useCallback(
    async (verse: BibleVerse, verseIndex: number, topic?: TopicVerseSource) => {
      const reference = formatVerseReference(
        verse.bookName,
        verse.chapter,
        verse.verse,
        currentTranslation?.abbreviation,
      )

      // Fetch secondary verse if secondary translation is selected
      let secondaryText: string | undefined
      let secondaryBookName: string | undefined
      let secondaryTranslationAbbreviation: string | undefined

      if (secondaryTranslation) {
        const secondaryVerse = await getVerseByReference(
          secondaryTranslation.id,
          verse.bookCode,
          verse.chapter,
          verse.verse,
        )
        if (secondaryVerse) {
          secondaryText = secondaryVerse.text
          secondaryBookName = secondaryVerse.bookName
          secondaryTranslationAbbreviation = secondaryTranslation.abbreviation
        }
      }

      // Present temporarily
      const presented = await presentTemporaryBible.mutateAsync({
        verseId: verse.id,
        reference,
        text: verse.text,
        translationAbbreviation: currentTranslation?.abbreviation || '',
        bookName: verse.bookName,
        translationId: verse.translationId,
        bookId: verse.bookId,
        bookCode: verse.bookCode,
        chapter: verse.chapter,
        currentVerseIndex: verseIndex,
        secondaryText,
        secondaryBookName,
        secondaryTranslationAbbreviation,
        topic,
      })

      // Bring back whatever highlighting was saved with this verse. Live
      // highlights are one global set wiped on hide, so without this the
      // marking a bookmark holds would never reach the screen again. The most
      // recent bookmark of the verse wins when it has been saved twice; an
      // empty set clears the previous slide's marks rather than letting them
      // bleed onto this verse.
      const savedStyleRanges =
        [...bibleBookmarksRef.current]
          .reverse()
          .find(
            (bookmark) =>
              bookmark.verseId === verse.id && bookmark.styleRanges.length > 0,
          )?.styleRanges ?? []

      if (
        savedStyleRanges.length > 0 ||
        (slideHighlightsRef.current?.length ?? 0) > 0
      ) {
        setSlideHighlightsRef.current.mutate(savedStyleRanges)
      }

      // Add to Bible history
      addToHistory.mutate({
        verseId: verse.id,
        reference,
        text: verse.text,
        translationAbbreviation: currentTranslation?.abbreviation || '',
        bookName: verse.bookName,
        translationId: verse.translationId,
        bookId: verse.bookId,
        chapter: verse.chapter,
        verse: verse.verse,
      })

      return presented
    },
    [
      currentTranslation?.abbreviation,
      secondaryTranslation,
      presentTemporaryBible,
      addToHistory,
    ],
  )

  /**
   * Presents the verse the page's cursor has just moved to. Its echo finds the
   * cursor there or already past it, so it is never taken for a move.
   */
  const presentCursorVerse = useCallback(
    async (verse: BibleVerse, verseIndex: number) => {
      if (!canPresent) return
      await sendOwn(() => presentVerseToScreen(verse, verseIndex))
    },
    [canPresent, sendOwn, presentVerseToScreen],
  )

  /**
   * Steps what is on the screen (into the next chapter, or through a topic),
   * once the verses the page already sent have landed: sent earlier, the step
   * could reach the server before the verse it steps from.
   */
  const stepOnScreen = useCallback(
    async (direction: 'next' | 'prev') => {
      await untilLanded()
      await navigateTemporary.mutateAsync({ direction })
    },
    [untilLanded, navigateTemporary],
  )

  // Auto-present verse when navigating to a new chapter (for chapter/book transitions)
  useEffect(() => {
    const { bookId, chapter, presentedIndex } = navigation.state
    if (!bookId || !chapter || verses.length === 0) return

    const prevChapter = prevChapterRef.current
    const chapterChanged =
      prevChapter &&
      (prevChapter.bookId !== bookId || prevChapter.chapter !== chapter)

    // Update ref for next comparison
    prevChapterRef.current = { bookId, chapter }

    // If chapter changed and we have a presentedIndex, present that verse
    if (chapterChanged && presentedIndex !== null) {
      // Skip if the chapter change was triggered by the server sync effect
      // to avoid redundant re-presentation (server already presented the verse)
      if (serverNavigatedChapterRef.current) {
        serverNavigatedChapterRef.current = false
        return
      }

      // Clamp the index to valid range
      const clampedIndex = Math.min(presentedIndex, verses.length - 1)
      const verse = verses[clampedIndex]
      // Already on the screen: the page followed it here. The guard above
      // can't tell: two server steps across chapters (John 3:16, then
      // Galatians 5:13) can both land before the first chapter's verses
      // do, and the first chapter took the guard. Sent again, the verse
      // would undo a step taken since and drop the topic it was shown from.
      if (
        verse &&
        verseOnScreen?.bookId === verse.bookId &&
        verseOnScreen.chapter === verse.chapter &&
        verseOnScreen.verseIndex === verse.verse - 1
      ) {
        return
      }
      if (verse) {
        // Update the index if it was clamped
        if (clampedIndex !== presentedIndex) {
          navigation.presentVerse(clampedIndex)
        }
        presentCursorVerse(verse, clampedIndex)
      }
    }
  }, [navigation, verses, presentCursorVerse, verseOnScreen])

  /** The header's way to the verse on the screen; the page follows it from there. */
  const handleOpenVerseOnScreen = useCallback(() => {
    if (!verseOnScreen) return
    const { bookId, bookName, chapter, verseIndex } = verseOnScreen
    // Moving to its chapter would present the verse again: it is up already.
    const prevChapter = prevChapterRef.current
    serverNavigatedChapterRef.current =
      prevChapter !== null &&
      (prevChapter.bookId !== bookId || prevChapter.chapter !== chapter)
    isBrowsingRef.current = false
    setPhoneTab('navigation')
    openPassage({ book: bookId, bookName, chapter, verse: verseIndex + 1 })
  }, [verseOnScreen, openPassage])

  // Handle verse selection - immediately present it
  const handleSelectVerse = useCallback(
    async (verse: BibleVerse, index: number) => {
      // Clear browse mode when selecting a verse (re-enables sync)
      isBrowsingRef.current = false
      // Mark as navigated so sync effect works for subsequent chapter changes
      hasNavigatedOnOpen.current = true
      navigation.presentVerse(index)
      // Clear select from URL so searchedIndex effect doesn't re-apply stale
      // verse. The verse names its own chapter: picked in a neighbouring
      // chapter of the list, it is presented after the page has moved there,
      // through a callback that still holds the chapter it was picked from.
      if (urlSelectOnly) {
        navigate({
          to: '/bible',
          search: {
            book: verse.bookId,
            // The name the page shows the book by, unless it is another book
            bookName:
              verse.bookId === navigation.state.bookId
                ? navigation.state.bookName
                : verse.bookName,
            chapter: verse.chapter,
            verse: verse.verse,
          },
          replace: true,
        })
      }
      await presentCursorVerse(verse, index)
    },
    [navigation, presentCursorVerse, urlSelectOnly, navigate],
  )

  // A proposer picks the verse to propose: selected (the URL's select, like
  // a search result), never presented.
  const pickVerseToPropose = useCallback(
    (verse: BibleVerse) => {
      isBrowsingRef.current = true
      hasNavigatedOnOpen.current = true
      navigate({
        to: '/bible',
        search: {
          book: verse.bookId,
          bookName:
            verse.bookId === navigation.state.bookId
              ? navigation.state.bookName
              : verse.bookName,
          chapter: verse.chapter,
          verse: verse.verse,
          select: true,
        },
        replace: true,
      })
    },
    [navigate, navigation.state.bookId, navigation.state.bookName],
  )

  // A verse presented from a topic, drawn with the topic's template: the page
  // follows the screen to its chapter (the server sync), and Next walks on
  // through the topic's passages.
  const handlePresentTopicVerse = useCallback(
    async (verse: BibleVerse, topic: TopicVerseSource) => {
      if (!canPresent) return
      isBrowsingRef.current = false
      hasNavigatedOnOpen.current = true
      await presentVerseToScreen(verse, verse.verse - 1, topic)
    },
    [canPresent, presentVerseToScreen],
  )

  // Handle search result selection - navigate to verse via URL and select it (without presenting)
  const handleSelectSearchResult = useCallback(
    (result: BibleSearchResult) => {
      // Keep browse mode ON - user is just selecting/browsing, not presenting
      // This prevents the sync effect from overriding the user's selection with old server state
      // Browse mode will be cleared when user actually presents a verse (handleSelectVerse)
      isBrowsingRef.current = true
      // Mark as navigated so sync effect works for subsequent chapter changes
      hasNavigatedOnOpen.current = true

      // Navigate via URL - this will trigger the sync effect to update navigation state
      // Pass select=true to only select the verse without presenting it
      openPassage({
        book: result.bookId,
        bookName: result.bookName,
        chapter: result.chapter,
        verse: result.verse,
        select: true,
      })
    },
    [navigate],
  )

  // Handle next/previous verse navigation
  const handleNextVerse = useCallback(async () => {
    // A program step is live — carry on through the program, which is what the
    // operator is actually running.
    if (isScheduleLive) {
      await scheduleNav.goNext()
      return
    }

    // A bookmark slideshow is on screen — step through the chosen verses, not
    // the chapter.
    if (isSlideshowLive) {
      await navigateTemporary.mutateAsync({ direction: 'next' })
      return
    }

    // Active navigation clears browse mode so sync works for chapter transitions
    isBrowsingRef.current = false

    // A topic's verse is on screen — step through the topic's passages.
    if (isTopicVerseLive) {
      await stepOnScreen('next')
      return
    }

    const { presentedIndex, searchedIndex } = navigation.state
    const currentIndex = presentedIndex ?? searchedIndex ?? -1
    const nextIndex = currentIndex + 1

    // Bounds check
    if (nextIndex >= verses.length) {
      // If presenting, navigate to next chapter
      if (presentedIndex !== null) {
        await stepOnScreen('next')
      }
      return
    }

    // If currently presenting, present next verse
    if (presentedIndex !== null) {
      const verse = verses[nextIndex]
      if (verse) {
        navigation.presentVerse(nextIndex)
        await presentCursorVerse(verse, nextIndex)
      }
    } else {
      // Just move selection (not presenting)
      navigation.setSearchedIndex(nextIndex)
    }
  }, [
    isScheduleLive,
    isSlideshowLive,
    scheduleNav,
    navigation,
    verses,
    presentCursorVerse,
    stepOnScreen,
    navigateTemporary,
    isTopicVerseLive,
  ])

  const handlePreviousVerse = useCallback(async () => {
    // A program step is live — step back through the program.
    if (isScheduleLive) {
      await scheduleNav.goPrev()
      return
    }

    // A bookmark slideshow is on screen — step through the chosen verses, not
    // the chapter.
    if (isSlideshowLive) {
      await navigateTemporary.mutateAsync({ direction: 'prev' })
      return
    }

    // Active navigation clears browse mode so sync works for chapter transitions
    isBrowsingRef.current = false

    // A topic's verse is on screen — step through the topic's passages.
    if (isTopicVerseLive) {
      await stepOnScreen('prev')
      return
    }

    const { presentedIndex, searchedIndex } = navigation.state
    const currentIndex = presentedIndex ?? searchedIndex ?? 0
    const prevIndex = currentIndex - 1

    // Bounds check
    if (prevIndex < 0) {
      // If presenting, navigate to previous chapter
      if (presentedIndex !== null) {
        await stepOnScreen('prev')
      }
      return
    }

    // If currently presenting, present previous verse
    if (presentedIndex !== null) {
      const verse = verses[prevIndex]
      if (verse) {
        navigation.presentVerse(prevIndex)
        await presentCursorVerse(verse, prevIndex)
      }
    } else {
      // Just move selection (not presenting)
      navigation.setSearchedIndex(prevIndex)
    }
  }, [
    isScheduleLive,
    isSlideshowLive,
    scheduleNav,
    navigation,
    verses,
    presentCursorVerse,
    stepOnScreen,
    navigateTemporary,
    isTopicVerseLive,
  ])

  // Handle hide presentation (Escape) - clears slide but keeps selection
  const handleHidePresentation = useCallback(() => {
    // Disable sync until user selects a new verse (prevents race with clearSlide API)
    isBrowsingRef.current = true
    navigation.clearPresentation()
    clearSlide.mutate()
  }, [navigation, clearSlide])

  // Handle presenting the searched verse (Enter) - presents the searched verse if not already presented
  const handlePresentSearched = useCallback(async () => {
    const { searchedIndex, presentedIndex } = navigation.state
    // Only present if there's a searched verse that's not already presented
    if (searchedIndex !== null && searchedIndex !== presentedIndex) {
      const verse = verses[searchedIndex]
      if (verse) {
        // Clear browse mode so sync effect works for subsequent chapter changes
        isBrowsingRef.current = false
        navigation.presentVerse(searchedIndex)
        // Clear select from URL so the searchedIndex effect doesn't re-apply
        // after chapter transitions (the URL verse would match in the new chapter)
        if (urlSelectOnly) {
          navigate({
            to: '/bible',
            search: {
              book: navigation.state.bookId,
              bookName: navigation.state.bookName,
              chapter: navigation.state.chapter,
              verse: verse.verse,
            },
            replace: true,
          })
        }
        try {
          await presentCursorVerse(verse, searchedIndex)
        } catch {
          // The toast said why; the verse stays selected, to be shown again.
          navigation.clearPresentation()
        }
      }
    }
  }, [navigation, verses, presentCursorVerse, urlSelectOnly, navigate])

  // The page's own "show the selected verse" shortcut (Settings → Shortcuts →
  // Bible): the verse the search landed on, or the highlighted one; when that
  // is already what is live, just bring it back on screen.
  const handleShowSelectedVerse = useCallback(() => {
    if (!canPresent) return
    const { searchedIndex, presentedIndex } = navigation.state
    if (searchedIndex !== null && searchedIndex !== presentedIndex) {
      void handlePresentSearched()
      return
    }
    const index = searchedIndex ?? presentedIndex
    const verse = index !== null ? verses[index] : undefined
    if (verse && index !== null && index !== presentedIndex) {
      void presentVerseToScreen(verse, index)
      return
    }
    showSlide.mutate()
  }, [
    navigation.state,
    verses,
    handlePresentSearched,
    presentVerseToScreen,
    showSlide,
    canPresent,
  ])
  usePageShortcutEvent('bible', 'showSlide', handleShowSelectedVerse)

  // A verse kept in History or Bookmarks may be years old: a Bible installed
  // again since then gave its books other ids, so its name finds the book.
  const currentVerseTarget = useCallback(
    (target: VerseTarget & { bookName: string }) => {
      const book =
        primaryBooks.find(
          ({ id, bookName }) =>
            id === target.bookId && bookName === target.bookName,
        ) ?? primaryBooks.find(({ bookName }) => bookName === target.bookName)
      return { ...target, bookId: book?.id ?? target.bookId }
    },
    [primaryBooks],
  )
  // A verse picked in History or Bookmarks: select it without presenting
  // (navigated via the URL), on the navigation tab on a phone.
  const selectPanelVerse = useCallback(
    (kept: VerseTarget & { bookName: string }) => {
      const target = currentVerseTarget(kept)
      isBrowsingRef.current = true
      setPhoneTab('navigation')
      openPassage({
        book: target.bookId,
        bookName: target.bookName,
        chapter: target.chapter,
        verse: target.verse,
        select: true,
      })
    },
    [openPassage, currentVerseTarget],
  )
  const presentWhenSelected = usePresentWhenSelected({
    navigationState: navigation.state,
    verses,
    showSelected: handleShowSelectedVerse,
  })
  // A double-click in History or Bookmarks shows the verse right away.
  const presentPanelVerse = useCallback(
    (target: VerseTarget & { bookName: string }) => {
      selectPanelVerse(target)
      presentWhenSelected(currentVerseTarget(target))
    },
    [selectPanelVerse, presentWhenSelected, currentVerseTarget],
  )

  // Settings → Bible: "Present a verse as soon as I pick it" turns every
  // pick (search results, History, Bookmarks, a program) into a present.
  const autoPresent = useAutoPresentOnSelect()
  const pickPanelVerse = autoPresent.enabled
    ? presentPanelVerse
    : selectPanelVerse
  const pickSearchResult = useCallback(
    (result: BibleSearchResult) => {
      handleSelectSearchResult(result)
      if (autoPresent.enabled) presentWhenSelected(result)
    },
    [handleSelectSearchResult, autoPresent.enabled, presentWhenSelected],
  )
  const pickSchedulePassage = useCallback(
    (item: ScheduleItem) => {
      handleSelectSchedulePassage(item)
      const target = getSchedulePassageTarget(item)
      const book = primaryBooks.find((b) => b.bookName === target?.bookName)
      if (autoPresent.enabled && target && book) {
        presentWhenSelected({ ...target, bookId: book.id })
      }
    },
    [
      handleSelectSchedulePassage,
      autoPresent.enabled,
      primaryBooks,
      presentWhenSelected,
    ],
  )

  const locationNames = {
    bible: t('title'),
    search: t('navigation.search'),
  }
  const parent = bibleParent(navigation.state)
  const isOnBooks = navigation.state.level === 'books'
  /** Up one level (a chapter to its book, a book or a search to the books). */
  const openParent = () => {
    if (!parent) return
    if (isOnBooks) navigation.clearSearch()
    navigate({
      to: '/bible',
      search: parent.bookName
        ? { book: parent.bookId, bookName: parent.bookName }
        : {},
      replace: true,
    })
  }
  const parentName = parent ? bibleLocationName(parent, locationNames) : ''
  const pageBack = usePageBack({ name: parentName, open: openParent })
  // On a computer, Back (and Esc) on a search first clears it.
  const clearsSearch = isOnBooks && !isPhone
  const backDestination = clearsSearch ? parentName : pageBack.destination
  const handleGoBack = () => {
    // If there's a verse being presented, enable browse mode to prevent sync from snapping back
    if (tempContentType === 'bible') {
      isBrowsingRef.current = true
    }
    if (clearsSearch) openParent()
    else pageBack.goBack()
  }

  // Enable keyboard shortcuts (for chapters and verses levels, or books level with search)
  const isVersesLevel = navigation.state.level === 'verses'
  const isChaptersLevel = navigation.state.level === 'chapters'
  const isBooksLevelWithSearch =
    navigation.state.level === 'books' &&
    navigation.state.searchQuery.length > 0
  // Its keys move what is on the screens: none for who only follows them.
  const keyboardShortcutsEnabled =
    canPresent &&
    (isScheduleLive ||
      isVersesLevel ||
      isChaptersLevel ||
      isBooksLevelWithSearch)
  // Check if Bible content is actually displayed on screen (not just selected)
  const isPresentingBible = tempContentType === 'bible'
  useBibleKeyboardShortcuts({
    onNextVerse: handleNextVerse,
    onPreviousVerse: handlePreviousVerse,
    onGoBack: handleGoBack,
    onHidePresentation: handleHidePresentation,
    onPresentSearched: handlePresentSearched,
    enabled: keyboardShortcutsEnabled,
    isPresenting: isPresentingBible,
    // Arrows are gated on the verses level; a live program step counts too, so
    // next/prev keeps walking the program even from the books or chapters view.
    isVersesLevel: isVersesLevel || isScheduleLive,
  })

  const canNavigateVerses =
    isScheduleLive || (navigation.state.level === 'verses' && verses.length > 0)
  const isLive =
    !presentationState?.isHidden && hasScreenContent(presentationState)
  // The searched verse, not yet on the screens: the bar's middle button shows
  // it. With nothing on them only a verse just found has it: after Stop, or
  // back in the last chapter, there is no bar, and a tap on the verse shows it.
  const isJustFound = !!urlSelectOnly && !isReopened
  const showSearchedVerse =
    (isLive || isJustFound) &&
    navigation.state.searchedIndex !== null &&
    navigation.state.searchedIndex !== navigation.state.presentedIndex
      ? {
          onClick: handleShowSelectedVerse,
          isPending: presentTemporaryBible.isPending,
        }
      : undefined

  // The search the chapter was opened from: the menu reopens it behind it.
  const pageBefore = usePageBefore()
  const searchBefore =
    pageBefore?.pathname.startsWith('/bible') &&
    typeof pageBefore.search.q === 'string'
      ? pageBefore.search.q
      : undefined

  // Save Bible navigation state to localStorage when at verses level
  useEffect(() => {
    const {
      translationId,
      bookId,
      bookName,
      chapter,
      presentedIndex,
      searchedIndex,
      level,
    } = navigation.state
    if (
      level === 'verses' &&
      translationId &&
      bookId &&
      bookName &&
      chapter !== undefined
    ) {
      setBibleLastVisited({
        translationId,
        bookId,
        bookName,
        chapter,
        // Save whichever index is set (presented takes priority, then searched)
        verseIndex: presentedIndex ?? searchedIndex ?? undefined,
        searchQuery: searchBefore,
      })
    }
  }, [navigation.state, searchBefore])

  // Every Bible view the operator can rearrange. On a tablet the preview stays
  // pinned on top and the rest are tabs under it (previous, hide and next
  // move to the bottom bar); a phone has no preview, only the tabs. Who may
  // not see the screens has none either: the verses take its place.
  const workspacePanels: WorkspacePanel[] = [
    {
      id: 'control',
      title: t('controls.title'),
      pinned: true,
      available: !isPhone && canSeeScreen,
      render: () =>
        isLargeScreen ? (
          <BibleControlPanel
            onPrevVerse={handlePreviousVerse}
            onNextVerse={handleNextVerse}
            canNavigate={canNavigateVerses}
            onHide={handleHidePresentation}
            isHiding={clearSlide.isPending}
          />
        ) : (
          <PhoneStage testId="bible-phone-stage" />
        ),
    },
    {
      id: 'navigation',
      title: t('title'),
      render: () => (
        <div className={isLargeScreen ? 'relative h-full' : ''}>
          {/* The Bible list is only put out of sight, never unmounted: an
              operator lining up a passage keeps their search and their scroll
              while the program sings, and finds them still there afterwards. */}
          <div
            className={`${isLargeScreen ? 'absolute inset-0' : ''} ${
              showsLiveProgramItem
                ? isLargeScreen
                  ? 'invisible'
                  : 'hidden'
                : ''
            }`}
          >
            <BibleNavigationPanel
              navigation={navigation}
              // Who presents shows the verse; who proposes picks it to
              // propose; anyone else only reads the verses.
              onSelectVerse={
                canPresent
                  ? handleSelectVerse
                  : canPropose
                    ? pickVerseToPropose
                    : undefined
              }
              onSelectSearchResult={pickSearchResult}
              verseMenuItems={verseMenuItems}
              onPresentSearched={handlePresentSearched}
              onNextVerse={handleNextVerse}
              onPreviousVerse={handlePreviousVerse}
              focusTrigger={focusTrigger}
              onNavigateToBook={openBook}
              onNavigateToChapter={(bookId, bookName, chapter, verse) => {
                openPassage({
                  book: bookId,
                  bookName,
                  chapter,
                  verse,
                  select: verse !== undefined ? true : undefined,
                })
              }}
              onSearchQueryChange={(query) => {
                navigate({
                  to: '/bible',
                  search: query ? { q: query } : {},
                  replace: true,
                })
              }}
            />
          </div>

          {showsLiveProgramItem ? (
            <div
              className={`overflow-hidden rounded-xl border border-line bg-panel ${
                isLargeScreen ? 'absolute inset-0' : ''
              }`}
            >
              <div className={isLargeScreen ? 'absolute inset-0 p-4' : 'p-3'}>
                <ScheduleLiveItemPanel nav={scheduleNav} />
              </div>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'history',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: t('history.title'),
      collapsed: isLargeScreen && !historyOpen,
      render: () => (
        <BibleHistoryPanel
          isCollapsed={isLargeScreen && !historyOpen}
          onToggleCollapse={
            isLargeScreen ? () => setHistoryOpen(!historyOpen) : undefined
          }
          onSelectVerse={pickPanelVerse}
          onPresentVerse={presentPanelVerse}
        />
      ),
    },
    {
      id: 'bookmarks',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: t('bookmarks.title'),
      collapsed: isLargeScreen && !bookmarksOpen,
      render: () => (
        <BibleBookmarksPanel
          isCollapsed={isLargeScreen && !bookmarksOpen}
          onToggleCollapse={
            isLargeScreen ? () => setBookmarksOpen(!bookmarksOpen) : undefined
          }
          activeVerseId={focusedVerse?.id}
          translationId={primaryTranslation?.id}
          onSelectVerse={pickPanelVerse}
          onPresentVerse={presentPanelVerse}
        />
      ),
    },
    proposalsPanel,
    {
      id: 'topics',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: t('topics.title'),
      collapsed: isLargeScreen && !topicsOpen,
      // Its header, a topic's bar and its slideshow bar, then a whole passage.
      openMinHeight: 320,
      render: () => (
        <BibleTopicsPanel
          isCollapsed={isLargeScreen && !topicsOpen}
          onToggleCollapse={
            isLargeScreen ? () => setTopicsOpen(!topicsOpen) : undefined
          }
          translationId={primaryTranslation?.id}
          activeVerseId={focusedVerse?.id}
          onPresentVerse={handlePresentTopicVerse}
          onOpenVerse={(verse) => {
            // Select only, the same as a bookmark: the operator reads it in
            // its chapter before presenting it.
            isBrowsingRef.current = true
            setPhoneTab('navigation')
            openPassage({
              book: verse.bookId,
              bookName: verse.bookName,
              chapter: verse.chapter,
              verse: verse.verse,
              select: true,
            })
          }}
        />
      ),
    },
    {
      id: 'programs',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: tSchedules('panel.title'),
      collapsed: isLargeScreen && !programsOpen,
      render: () => (
        <SchedulePanel
          activeReference={activePassageReference}
          onSelectPassage={pickSchedulePassage}
          onSelectSong={handleSelectScheduleSong}
          onOpenSchedule={(scheduleId) =>
            navigate({
              to: '/schedules/$scheduleId',
              params: { scheduleId: String(scheduleId) },
            })
          }
          isCollapsed={isLargeScreen && !programsOpen}
          onToggleCollapse={
            isLargeScreen ? () => setProgramsOpen(!programsOpen) : undefined
          }
        />
      ),
    },
  ]

  const editLayoutAction = useEditLayoutAction('bible')

  const { state } = navigation
  const currentLocation: BibleLocation =
    state.level === 'verses'
      ? { bookName: state.bookName, chapter: state.chapter }
      : state.level === 'chapters'
        ? { bookName: state.bookName }
        : {}

  const bookmarkLabel = isCurrentVerseBookmarked
    ? t('bookmarks.remove')
    : t('bookmarks.add')

  /**
   * Mirrors the song page: the bookmark toggle is used all service long, so it
   * sits in the header as its own button (below); the rest stays in the menu.
   */
  const addToProgramAction: ActionMenuItem = {
    id: 'add-to-schedule',
    label: t('actionsMenu.addToSchedule'),
    description: candidatePassage
      ? tSchedules('panel.addVerse', { reference: candidatePassage.label })
      : tSchedules('panel.addVerseDisabled'),
    icon: <CalendarPlus size={18} />,
    disabled: !candidatePassage,
    onSelect: handleAddCurrentVerseToProgram,
    testId: 'bible-add-to-schedule',
  }
  const openOnScreen = verseOnScreen && {
    itemLabel: `${verseOnScreen.bookName} ${verseOnScreen.chapter}:${verseOnScreen.verseIndex + 1}`,
    onOpen: handleOpenVerseOnScreen,
    testId: 'bible-open-on-screen',
  }
  const openOnScreenItem = useOpenOnScreenItem(openOnScreen)
  const bibleActionItems: ActionMenuItem[] = [
    ...(isPhone ? openOnScreenItem : []),
    ...(canAddToProgram ? [addToProgramAction] : []),
    // Panels only form movable columns on a large screen; on a phone they are
    // a plain stack, so there is nothing to rearrange.
    ...(isLargeScreen ? [editLayoutAction] : []),
  ]

  return (
    <PagePermissionGuard permission="bible.view">
      <div className="flex flex-col gap-4 h-full lg:overflow-hidden">
        <PageHeader
          back={
            parent && (
              <BackButton
                destination={backDestination}
                onClick={handleGoBack}
                escapeGoesBack={keyboardShortcutsEnabled && !isPresentingBible}
                testId="bible-back"
              />
            )
          }
          title={bibleLocationName(currentLocation, locationNames)}
          // In the song page's order: what is on screen, the
          // bookmark, the ⋯ menu, then proposing a change.
          actions={
            <>
              {openOnScreen && !isPhone && (
                <OpenOnScreenButton {...openOnScreen} />
              )}
              <HeaderBookmarkButton
                isBookmarked={isCurrentVerseBookmarked}
                onToggle={handleToggleBookmark}
                label={bookmarkLabel}
                disabled={!focusedVerse}
                testId="bible-bookmark-toggle"
              />
              <ActionMenu
                items={bibleActionItems}
                label={t('actionsMenu.trigger')}
                testId="bible-actions-menu"
              />
              <ProposeButton
                title={tProposals('proposeVerse')}
                hint={tProposals('pickVerse')}
                request={focusedVerseProposal}
              />
            </>
          }
        />

        {translationsLoading ? (
          <div className="flex items-center justify-center flex-1">
            <Loader2
              className="w-8 h-8 animate-spin text-fg-hint"
              strokeWidth={1}
            />
          </div>
        ) : libraryLoading.bible && libraryLoading.isStuck ? (
          <LibraryStuck />
        ) : libraryLoading.bible ? (
          // A browser's first start: the Bible downloads behind the app.
          <div
            className="text-center py-12 flex-1 flex flex-col items-center justify-center"
            data-testid="bible-library-loading"
          >
            <Book
              className="w-16 h-16 mx-auto mb-4 text-fg-hint"
              strokeWidth={1}
            />
            <h2 className="text-base font-semibold text-fg mb-2">
              {t('empty.loadingTitle')}
            </h2>
            <p className="text-sm text-fg-hint mb-4">
              {t('empty.loadingDescription')}
            </p>
          </div>
        ) : selectedTranslations.length > 0 ? (
          <>
            <Workspace
              id="bible"
              panels={workspacePanels}
              defaultLayout={BIBLE_WORKSPACE_LAYOUT}
              defaultColumnSizes={['30%', '40%', '30%']}
              previewPanelId="control"
              stacked={!isLargeScreen}
              stackedAsTabs
              activeTab={phoneTab}
              onActiveTabChange={setPhoneTab}
              className="lg:flex-1 lg:min-h-0"
            />
            {!isLargeScreen && (
              <PhoneSlideControls
                testId="bible-phone"
                keepsTabBar
                // A song (or anything but the Bible) on the screens: previous
                // and next move it, as in the control room.
                movesLive={isLive && tempContentType !== 'bible'}
                onPrev={handlePreviousVerse}
                onNext={handleNextVerse}
                canPrev={canNavigateVerses}
                canNext={canNavigateVerses}
                isNavigating={false}
                onHide={handleHidePresentation}
                isHiding={clearSlide.isPending}
                project={showSearchedVerse}
              />
            )}
          </>
        ) : translations.length > 0 ? (
          // Translations exist but none selected - prompt to go to settings
          <div className="text-center py-12 flex-1 flex flex-col items-center justify-center">
            <Book
              className="w-16 h-16 mx-auto mb-4 text-fg-hint"
              strokeWidth={1}
            />
            <h2 className="text-base font-semibold text-fg mb-2">
              {t('empty.noTranslationsSelected')}
            </h2>
            <p className="text-sm text-fg-hint mb-4">
              {t('empty.noTranslationsSelectedDescription')}
            </p>
          </div>
        ) : (
          // No translations imported at all
          <div className="text-center py-12 flex-1 flex flex-col items-center justify-center">
            <Book
              className="w-16 h-16 mx-auto mb-4 text-fg-hint"
              strokeWidth={1}
            />
            <h2 className="text-base font-semibold text-fg mb-2">
              {t('empty.title')}
            </h2>
            <p className="text-sm text-fg-hint mb-4">
              {t('empty.description')}
            </p>
            <Link
              to="/settings/bible/translations"
              className="inline-flex items-center gap-2 h-9 px-3.5 text-sm font-medium bg-primary hover:bg-primary/90 text-white rounded-lg transition-colors"
            >
              <Settings className="w-4 h-4" strokeWidth={1.5} />
              {t('actions.openSettings')}
            </Link>
          </div>
        )}
      </div>
    </PagePermissionGuard>
  )
}
