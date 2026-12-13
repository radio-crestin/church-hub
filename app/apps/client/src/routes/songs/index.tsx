import {
  createFileRoute,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { Eye, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp, phoneServerMode } from '~/config'
import { useFocusSearchEvent } from '~/features/keyboard-shortcuts/utils'
import { getSongsLastVisited } from '~/features/navigation'
import { usePresentationState } from '~/features/presentation'
import type { ScheduleItem } from '~/features/schedules'
import {
  AddSongToScheduleModal,
  getSchedulePassageTarget,
  SchedulePanel,
  useAddItemToSchedule,
  useAddToProgramMenuItem,
  useSelectedScheduleId,
} from '~/features/schedules'
import { DiscoverButton } from '~/features/song-discovery'
import { SongBookmarksPanel, SongList } from '~/features/songs/components'
import { useSearchHistoryById, useSongBookmarks } from '~/features/songs/hooks'
import { openSongWindow } from '~/features/songs/utils/openSongWindow'
import type { WorkspaceLayout, WorkspacePanel } from '~/features/workspace'
import { useEditLayoutAction, Workspace } from '~/features/workspace'
import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { ActionMenu } from '~/ui/menu'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { PermissionGate } from '~/ui/PermissionGate'
import { Page, PageHeader } from '~/ui/page'
import { useToast } from '~/ui/toast'

/**
 * The songs page opens as the list beside the Marcaje / Programe stack. From
 * there the operator can drag either panel anywhere — under the list, into its
 * own column, or above the other.
 */
const SONGS_WORKSPACE_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-1', panelIds: ['list'] },
    { id: 'col-2', panelIds: ['bookmarks', 'schedules'] },
  ],
}

interface SongsSearchParams {
  q?: string
  fromSong?: boolean
  selectedSongId?: number
  reset?: number
  focus?: boolean
  aiSearchId?: number
}

export const Route = createFileRoute('/songs/')({
  component: SongsPage,
  validateSearch: (search: Record<string, unknown>): SongsSearchParams => ({
    q: typeof search.q === 'string' ? search.q : undefined,
    fromSong: search.fromSong === true || search.fromSong === 'true',
    selectedSongId:
      typeof search.selectedSongId === 'number'
        ? search.selectedSongId
        : typeof search.selectedSongId === 'string'
          ? parseInt(search.selectedSongId, 10) || undefined
          : undefined,
    reset:
      typeof search.reset === 'number'
        ? search.reset
        : typeof search.reset === 'string'
          ? parseInt(search.reset, 10) || undefined
          : undefined,
    focus: search.focus === true || search.focus === 'true',
    aiSearchId:
      typeof search.aiSearchId === 'number'
        ? search.aiSearchId
        : typeof search.aiSearchId === 'string'
          ? parseInt(search.aiSearchId, 10) || undefined
          : undefined,
  }),
})

const isOnSongList = (pathname: string) =>
  pathname.replace(/\/$/, '') === '/songs'

function SongsPage() {
  const { t } = useTranslation('songs')
  const { t: tCommon } = useTranslation('common')
  const { t: tSchedules } = useTranslation('schedules')
  const navigate = useNavigate()
  const router = useRouter()
  const {
    q: searchQuery = '',
    fromSong,
    selectedSongId,
    reset,
    focus,
    aiSearchId,
  } = useSearch({
    from: '/songs/',
  })
  const { showToast } = useToast()
  const addItemToScheduleMutation = useAddItemToSchedule()
  // The program the Programe panel has picked — what a row's "add to program"
  // button targets when there is one.
  const selectedScheduleId = useSelectedScheduleId()
  const [showAddToScheduleModal, setShowAddToScheduleModal] = useState(false)
  const [bookmarkSongIds, setBookmarkSongIds] = useState<number[]>([])
  const [focusTrigger, setFocusTrigger] = useState(0)
  // Both side panels are collapsible here, exactly as on the song page, and
  // remember their state across visits.
  const [bookmarksOpen, setBookmarksOpen] = usePersistedBoolean(
    'songs-list:bookmarks-open',
    true,
  )
  const [schedulesOpen, setSchedulesOpen] = usePersistedBoolean(
    'songs-list:schedules-open',
    false,
  )
  const [isLargeScreen, setIsLargeScreen] = useState(false)

  // Build URL path for search history storage
  const urlPath = useMemo(() => {
    return searchQuery ? `/songs/?q=${encodeURIComponent(searchQuery)}` : null
  }, [searchQuery])

  // Fetch search history by ID when aiSearchId is present
  const { data: searchHistoryData } = useSearchHistoryById(aiSearchId)
  const { data: bookmarks = [] } = useSongBookmarks()

  // Get AI results from history if available (only for AI searches)
  const initialAIResults = useMemo(() => {
    if (
      searchHistoryData?.searchType === 'ai' &&
      searchHistoryData?.aiResults
    ) {
      return searchHistoryData.aiResults
    }
    return undefined
  }, [searchHistoryData])

  // Handle when AI search is saved - update URL with the aiSearchId
  const handleAISearchSaved = useCallback(
    (savedId: number) => {
      navigate({
        to: '/songs',
        search: {
          q: searchQuery || undefined,
          aiSearchId: savedId,
        },
        replace: true,
      })
    },
    [navigate, searchQuery],
  )

  // Listen for focus events from keyboard shortcuts when already on this route
  useFocusSearchEvent(
    '/songs',
    useCallback(() => {
      setFocusTrigger((prev) => prev + 1)
    }, []),
  )

  // Handle focus from keyboard shortcut - trigger focus on search input
  useEffect(() => {
    if (reset || focus) {
      // Clear the reset/focus param from URL
      navigate({
        to: '/songs',
        search: {
          q: reset ? undefined : searchQuery || undefined,
        },
        replace: true,
      })
      // Trigger focus in SongList
      setFocusTrigger((prev) => prev + 1)
    }
  }, [reset, focus, navigate, searchQuery])

  const { data: presentationState } = usePresentationState()
  const hasNavigatedOnOpen = useRef(false)

  // Auto-navigate to presented song or last visited song on initial page open
  useEffect(() => {
    if (hasNavigatedOnOpen.current) return

    // Skip auto-navigation when coming back from a song
    // Set flag to prevent re-evaluation when search query changes
    if (fromSong) {
      hasNavigatedOnOpen.current = true
      return
    }

    // Wait for presentation state to load before making navigation decisions
    if (presentationState === undefined) return

    // Decided once, on open: a song going live later must not pull the
    // operator away from the list, and a song they already clicked (the router
    // moves to it before it loads) wins over the live one.
    hasNavigatedOnOpen.current = true
    if (!isOnSongList(router.state.location.pathname)) return

    // Priority 1: Navigate to currently presented song
    if (presentationState?.temporaryContent?.type === 'song') {
      const presentedSongId = presentationState.temporaryContent.data.songId
      hasNavigatedOnOpen.current = true
      navigate({
        to: '/songs/$songId',
        params: { songId: String(presentedSongId) },
        search: {
          q: searchQuery || undefined,
        },
      })
      return
    }

    // Priority 2: highlight the last visited song — never navigate to it.
    // The remembered song is a highlight, not a navigation trigger: it's
    // passed through as `selectedSongId`, which SongList only turns into a
    // scroll/selection once it finds that id in the *currently rendered*
    // list (see initialSelectedSongId in SongList.tsx). If the song isn't
    // loaded (or no longer exists), it's silently ignored instead of
    // forcing the page to open a song the operator didn't ask for.
    const lastVisited = getSongsLastVisited()
    if (lastVisited?.songId) {
      hasNavigatedOnOpen.current = true
      navigate({
        to: '/songs',
        search: {
          q: lastVisited.searchQuery || searchQuery || undefined,
          selectedSongId: lastVisited.songId,
        },
        replace: true,
      })
    }
  }, [presentationState, navigate, router, searchQuery, fromSong])

  const handleSongClick = (songId: number) => {
    navigate({
      to: '/songs/$songId',
      params: { songId: String(songId) },
      search: {
        q: searchQuery || undefined,
        aiSearchId: aiSearchId || undefined,
      },
    })
  }

  const handleSearchChange = (query: string) => {
    // Clear aiSearchId when search query changes
    navigate({
      to: '/songs',
      search: { q: query || undefined },
      replace: true,
    })
  }

  // Track screen size for responsive layout
  useEffect(() => {
    const checkScreenSize = () => setIsLargeScreen(window.innerWidth >= 1024)
    checkScreenSize()
    window.addEventListener('resize', checkScreenSize)
    return () => window.removeEventListener('resize', checkScreenSize)
  }, [])

  const handleBookmarkSongClick = useCallback(
    (bookmark: { songId: number }) => {
      navigate({
        to: '/songs/$songId',
        params: { songId: String(bookmark.songId) },
        search: { q: searchQuery || undefined },
      })
    },
    [navigate, searchQuery],
  )

  const handleAddAllToSchedule = useCallback((songIds: number[]) => {
    setBookmarkSongIds(songIds)
    setShowAddToScheduleModal(true)
  }, [])

  /**
   * The song row's "add to program" button.
   *
   * With a program already picked in the Programe panel it lands in one press,
   * exactly where the old drag put it. With none picked it opens the program
   * picker instead of complaining: the panel that would let you pick is
   * desktop-only, so a "pick a program first" toast would dead-end on a phone.
   */
  const handleAddSongToSchedule = useCallback(
    (song: { id: number; title: string }) => {
      if (!selectedScheduleId) {
        setBookmarkSongIds([song.id])
        setShowAddToScheduleModal(true)
        return
      }
      addItemToScheduleMutation.mutate(
        { scheduleId: selectedScheduleId, input: { songId: song.id } },
        {
          onSuccess: () =>
            showToast(
              tSchedules('panel.songAdded', { title: song.title }),
              'success',
            ),
          onError: () => showToast(tSchedules('messages.error'), 'error'),
        },
      )
    },
    [selectedScheduleId, addItemToScheduleMutation, showToast, tSchedules],
  )

  /** A song's right-click menu gets the presentations to add it to. */
  const addToProgramItem = useAddToProgramMenuItem()
  const songMenuItems = useCallback(
    (song: { id: number; title: string }) => {
      const item = addToProgramItem({
        input: { songId: song.id },
        addedMessage: tSchedules('panel.songAdded', { title: song.title }),
        onChooseMore: () => {
          setBookmarkSongIds([song.id])
          setShowAddToScheduleModal(true)
        },
      })
      return item ? [item] : []
    },
    [addToProgramItem, tSchedules],
  )

  const handleOpenSchedule = useCallback(
    (scheduleId: number) => {
      navigate({
        to: '/schedules/$scheduleId',
        params: { scheduleId: String(scheduleId) },
      })
    },
    [navigate],
  )

  /**
   * "Vezi si versete" is on and a verse row was clicked — jump into the Bible
   * module at that exact passage, selected but not projected.
   */
  const handleSchedulePassageClick = useCallback(
    (item: ScheduleItem) => {
      const target = getSchedulePassageTarget(item)
      if (!target) return
      navigate({
        to: '/bible',
        search: {
          bookName: target.bookName,
          chapter: target.chapter,
          verse: target.verse,
          select: true,
        },
      })
    },
    [navigate],
  )

  const handleScheduleSongClick = useCallback(
    (targetSongId: number) => {
      navigate({
        to: '/songs/$songId',
        params: { songId: String(targetSongId) },
        search: { q: searchQuery || undefined },
      })
    },
    [navigate, searchQuery],
  )

  const presentedSong =
    presentationState?.temporaryContent?.type === 'song'
      ? presentationState.temporaryContent.data
      : null
  const presentedSongId = presentedSong?.songId ?? null

  const handleFocusPresentedSong = useCallback(() => {
    if (presentedSongId) {
      navigate({
        to: '/songs/$songId',
        params: { songId: String(presentedSongId) },
        search: { q: searchQuery || undefined },
      })
    }
  }, [presentedSongId, navigate, searchQuery])

  // Marcaje and Programe sit beside the list on a computer; on a phone each is
  // a tab next to it, always open (the tab is the toggle).
  const workspacePanels: WorkspacePanel[] = [
    {
      id: 'list',
      title: t('title'),
      render: () => (
        <SongList
          onSongClick={handleSongClick}
          onSongMiddleClick={openSongWindow}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          initialSelectedSongId={selectedSongId}
          focusTrigger={focusTrigger}
          initialAIResults={initialAIResults}
          aiSearchId={aiSearchId}
          urlPath={urlPath ?? undefined}
          onAISearchSaved={handleAISearchSaved}
          showRowActions
          onAddSongToSchedule={handleAddSongToSchedule}
          songMenuItems={songMenuItems}
        />
      ),
    },
    {
      id: 'bookmarks',
      title: t('bookmarks.title'),
      collapsed: !bookmarksOpen,
      render: () => (
        <SongBookmarksPanel
          onSelectSong={handleBookmarkSongClick}
          onSongPresented={handleScheduleSongClick}
          onAddAllToSchedule={handleAddAllToSchedule}
          acceptsSongDrop
          isCollapsed={isLargeScreen && !bookmarksOpen}
          onToggleCollapse={
            isLargeScreen ? () => setBookmarksOpen(!bookmarksOpen) : undefined
          }
        />
      ),
    },
    {
      id: 'schedules',
      title: tSchedules('panel.title'),
      collapsed: !schedulesOpen,
      render: () => (
        <SchedulePanel
          onSelectSong={handleScheduleSongClick}
          onSongPresented={handleScheduleSongClick}
          onSelectPassage={handleSchedulePassageClick}
          onOpenSchedule={handleOpenSchedule}
          acceptsSongDrop
          onAddAllBookmarks={
            bookmarks.length > 0
              ? () => handleAddAllToSchedule(bookmarks.map((b) => b.songId))
              : undefined
          }
          isCollapsed={isLargeScreen && !schedulesOpen}
          onToggleCollapse={
            isLargeScreen ? () => setSchedulesOpen(!schedulesOpen) : undefined
          }
        />
      ),
    },
  ]

  const editLayoutAction = useEditLayoutAction('songs-list')

  return (
    <PagePermissionGuard permission="songs.view">
      <Page>
        <PageHeader
          title={t('title')}
          actions={
            <>
              {presentedSongId && (
                <button
                  type="button"
                  onClick={handleFocusPresentedSong}
                  className="flex h-8 items-center gap-2 px-3 text-sm font-medium bg-raised text-fg shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover rounded-lg transition-colors"
                  title={t('bookmarks.focusPresentedSong')}
                >
                  <Eye className="w-4 h-4 text-live" strokeWidth={1.5} />
                  <span className="hidden sm:inline truncate max-w-[200px]">
                    {presentedSong?.title}
                  </span>
                </button>
              )}
              {/* Discovering + importing from external sources is a create
                operation — same gate as the create button, same route guard.
                Songs waiting for approval add a small button that syncs them.
                The sources are the church PC's: the web app has none, nor
                the phone app without one. */}
              {!isWebApp && !phoneServerMode() && (
                <PermissionGate permission="songs.create">
                  <DiscoverButton />
                </PermissionGate>
              )}
              {/* Creating songs requires songs.create — hide the button entirely
                for users without it (the /songs/new route is guarded too). */}
              <PermissionGate permission="songs.create">
                <button
                  type="button"
                  onClick={() =>
                    navigate({
                      to: '/songs/$songId',
                      params: { songId: 'new' },
                    })
                  }
                  className="flex h-8 items-center gap-2 px-3 text-sm font-medium bg-primary hover:bg-indigo-700 text-white rounded-lg transition-colors"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  <span className="hidden sm:inline">
                    {t('actions.create')}
                  </span>
                </button>
              </PermissionGate>
              {/* Panels only form movable columns on a large screen. */}
              <ActionMenu
                items={isLargeScreen ? [editLayoutAction] : []}
                label={tCommon('actionsMenu.trigger')}
                testId="songs-actions-menu"
              />
            </>
          }
        />

        <Workspace
          id="songs-list"
          panels={workspacePanels}
          defaultLayout={SONGS_WORKSPACE_LAYOUT}
          defaultColumnSizes={['70%', '30%']}
          stacked={!isLargeScreen}
          stackedAsTabs
          className="flex-1 min-h-0"
        />

        <AddSongToScheduleModal
          isOpen={showAddToScheduleModal}
          songIds={bookmarkSongIds}
          onClose={() => setShowAddToScheduleModal(false)}
        />
      </Page>
    </PagePermissionGuard>
  )
}
