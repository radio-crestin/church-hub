import {
  createFileRoute,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { Bookmark, CalendarDays, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { hasPcTools } from '~/features/app-runtime'
import { arrivedThroughHistory } from '~/features/history-navigation'
import { useFocusSearchEvent } from '~/features/keyboard-shortcuts/utils'
import {
  clearSectionLastVisited,
  getSongsLastVisited,
} from '~/features/navigation'
import {
  OpenOnScreenButton,
  useOpenOnScreenItem,
  usePresentationState,
} from '~/features/presentation'
import {
  PROPOSALS_PANEL_ID,
  useProposalsWorkspacePanel,
} from '~/features/proposals'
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
import { LastSongButton } from '~/features/songs/components/LastSongButton'
import { useSearchHistoryById, useSongBookmarks } from '~/features/songs/hooks'
import { useLastSongItem } from '~/features/songs/hooks/useLastSongItem'
import { useLastSongShown } from '~/features/songs/hooks/useLastSongShown'
import { useSongsPhoneMenu } from '~/features/songs/hooks/useSongsPhoneMenu'
import { warmSongsPage } from '~/features/songs/loaders/warmSongsPage'
import { getSongOnScreen } from '~/features/songs/utils/getSongOnScreen'
import { openSongWindow } from '~/features/songs/utils/openSongWindow'
import {
  SONGS_SHOWN_PANEL_ID,
  useSongsShownWorkspacePanel,
} from '~/features/songs-shown'
import type { WorkspaceLayout, WorkspacePanel } from '~/features/workspace'
import {
  SIDE_PANEL_MAX_WIDTH,
  useEditLayoutAction,
  useWorkspaceSection,
  Workspace,
} from '~/features/workspace'
import { useIsPhone } from '~/hooks/useIsPhone'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { ActionMenu } from '~/ui/menu'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { PermissionGate, useHasPermission } from '~/ui/PermissionGate'
import { Page, PageHeader } from '~/ui/page'
import { useToast } from '~/ui/toast'

/**
 * The songs page opens as the list beside the Marcaje / Istoric / Propuneri /
 * Programe stack. From there the operator can drag either panel anywhere — under the list, into its
 * own column, or above the other.
 */
const SONGS_WORKSPACE_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-1', panelIds: ['list'] },
    {
      id: 'col-2',
      panelIds: [
        'bookmarks',
        SONGS_SHOWN_PANEL_ID,
        PROPOSALS_PANEL_ID,
        'schedules',
      ],
    },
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

/** A search's address, as the search history keeps it. */
const searchPath = (query: string) => `/songs/?q=${encodeURIComponent(query)}`

export const Route = createFileRoute('/songs/')({
  component: SongsPage,
  loader: () => warmSongsPage(),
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

function SongsPage() {
  const canAddToProgram = useHasPermission('programs.edit')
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
  // The bar beside the page shows and hides each section; the device keeps
  // which are shown.
  const bookmarksSection = useWorkspaceSection(
    'songs-list:bookmarks-open',
    Bookmark,
    true,
  )
  const schedulesSection = useWorkspaceSection(
    'songs-list:schedules-open',
    CalendarDays,
    false,
  )
  const [isLargeScreen, setIsLargeScreen] = useState(false)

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
    (savedId: number, query: string) => {
      navigate({
        to: '/songs',
        search: { q: query, aiSearchId: savedId },
        replace: true,
      })
    },
    [navigate],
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

  // Opened without a song to come back to, the list highlights the song last
  // visited — a highlight, never a navigation. It's passed through as
  // `selectedSongId`, which SongList only turns into a scroll/selection once it
  // finds that id in the *currently rendered* list (see initialSelectedSongId
  // in SongList.tsx); a song that isn't loaded or no longer exists is ignored.
  // What is on the screen never moves the list: the header's "open what's on
  // screen" button goes there. Already on its way elsewhere (a file dropped
  // while the page opened heads for Song discovery), it stays out of the way:
  // its replace would cancel that navigation.
  useEffect(() => {
    if (hasNavigatedOnOpen.current) return
    hasNavigatedOnOpen.current = true
    if (fromSong) return
    if (router.latestLocation.pathname.replace(/\/$/, '') !== '/songs') return

    const lastVisited = getSongsLastVisited()
    if (lastVisited?.songId) {
      navigate({
        to: '/songs',
        search: {
          q: lastVisited.searchQuery || searchQuery || undefined,
          selectedSongId: lastVisited.songId,
          aiSearchId: aiSearchId ?? lastVisited.aiSearchId,
        },
        replace: true,
      })
      // Back from a song: the list is now the page Songs reopens.
      if (arrivedThroughHistory()) clearSectionLastVisited('songs')
    }
  }, [navigate, router, searchQuery, fromSong, aiSearchId])

  // The search last told, before the address (and this page) follows it: a
  // song opened with Enter comes in the same moment.
  const toldQueryRef = useRef(searchQuery)
  useEffect(() => {
    toldQueryRef.current = searchQuery
  }, [searchQuery])

  const handleSongClick = (songId: number) => {
    navigate({
      to: '/songs/$songId',
      params: { songId: String(songId) },
      search: {
        q: toldQueryRef.current || undefined,
        aiSearchId: aiSearchId || undefined,
      },
    })
  }

  const handleSearchChange = (query: string) => {
    // Already on its way elsewhere (its next page still loads), the search
    // must not call it back.
    if (router.latestLocation.pathname.replace(/\/$/, '') !== '/songs') return
    toldQueryRef.current = query
    // Clear aiSearchId when search query changes
    navigate({
      to: '/songs',
      search: { q: query || undefined },
      replace: true,
    })
    // Written now: a song opened in the same moment gets an entry of its own.
    router.history.flush()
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

  const songOnScreen = getSongOnScreen(presentationState)
  const proposalsPanel = useProposalsWorkspacePanel('songs-list', isLargeScreen)
  const songsShownPanel = useSongsShownWorkspacePanel({
    workspaceId: 'songs-list',
    isLargeScreen,
    startsShown: true,
    onOpenSong: handleScheduleSongClick,
  })

  // Marcaje, Istoric, Propuneri and Programe sit beside the list on a computer; on a
  // phone each is a tab next to it, in that order, always open (the tab is
  // the toggle).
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
          searchPath={searchPath}
          onAISearchSaved={handleAISearchSaved}
          showRowActions
          onAddSongToSchedule={
            canAddToProgram ? handleAddSongToSchedule : undefined
          }
          songMenuItems={songMenuItems}
        />
      ),
    },
    {
      id: 'bookmarks',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: t('bookmarks.title'),
      section: bookmarksSection,
      render: () => (
        <SongBookmarksPanel
          onSelectSong={handleBookmarkSongClick}
          onSongPresented={handleScheduleSongClick}
          onAddAllToSchedule={handleAddAllToSchedule}
          acceptsSongDrop
          onHide={
            isLargeScreen ? () => bookmarksSection.setShown(false) : undefined
          }
        />
      ),
    },
    songsShownPanel,
    proposalsPanel,
    {
      id: 'schedules',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: tSchedules('panel.title'),
      section: schedulesSection,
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
          onHide={
            isLargeScreen ? () => schedulesSection.setShown(false) : undefined
          }
        />
      ),
    },
  ]

  const editLayoutAction = useEditLayoutAction('songs-list')
  const isPhone = useIsPhone()
  const onScreen = songOnScreen && {
    itemLabel: songOnScreen.title,
    onOpen: () => handleScheduleSongClick(songOnScreen.songId),
    testId: 'songs-open-on-screen',
  }
  // None on the screens: the way back to the one shown last.
  const lastSongShown = useLastSongShown()
  const lastSong =
    presentationState && !songOnScreen && lastSongShown
      ? {
          title: lastSongShown.title,
          onOpen: () => handleScheduleSongClick(lastSongShown.id),
          testId: 'songs-open-last',
        }
      : null
  // Below a large screen the title needs the header's room: it is in the menu.
  const lastSongItem = useLastSongItem(isLargeScreen ? null : lastSong)
  const phoneMenuItems = [
    ...useOpenOnScreenItem(onScreen),
    ...lastSongItem,
    ...useSongsPhoneMenu(),
  ]
  const menuItems = isPhone
    ? phoneMenuItems
    : // Panels only form movable columns on a large screen.
      isLargeScreen
      ? [editLayoutAction]
      : lastSongItem

  return (
    <PagePermissionGuard permission="songs.view">
      <Page>
        <PageHeader
          title={t('title')}
          actions={
            <>
              {onScreen && !isPhone && <OpenOnScreenButton {...onScreen} />}
              {lastSong && isLargeScreen && (
                // Below 1280px the page's own title needs some of its room.
                <div className="flex max-w-[270px] xl:max-w-none">
                  <LastSongButton {...lastSong} />
                </div>
              )}
              {/* Discovering + importing from external sources is a create
                operation — same gate as the create button, same route guard.
                Songs waiting for approval add a small button that syncs them.
                The sources are the church PC's. */}
              {hasPcTools() && (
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
                  aria-label={t('actions.create')}
                  data-testid="songs-add"
                  className="flex h-8 items-center gap-2 px-3 text-sm font-medium bg-primary hover:bg-indigo-700 text-white rounded-lg transition-colors"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  <span className={PHONE_BAR_LABEL}>{t('actions.create')}</span>
                </button>
              </PermissionGate>
              <ActionMenu
                items={menuItems}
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
