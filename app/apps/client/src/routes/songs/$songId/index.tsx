import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useNavigate, useSearch } from '@tanstack/react-router'
import {
  Bookmark,
  CalendarDays,
  CalendarPlus,
  Compass,
  Download,
  Eye,
  FileMusic,
  FileText,
  ImageOff,
  Layers,
  Loader2,
  Music,
  Music2,
  Pencil,
  Projector,
  Tag,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChordVersionPicker } from '~/features/chord-versions'
import { usePageBack, usePageBefore } from '~/features/history-navigation'
import { usePageShortcutEvent } from '~/features/keyboard-shortcuts/utils'
import { useCanUseMusic } from '~/features/music/hooks/useCanUseMusic'
import {
  clearSectionLastVisited,
  setSongsLastVisited,
} from '~/features/navigation'
import type { TemporaryContent } from '~/features/presentation'
import {
  OpenOnScreenButton,
  PhoneSlideControls,
  PhoneStage,
  useCanPresent,
  useCanSeeScreen,
  useClearTemporaryContent,
  useNavigateTemporary,
  useOpenOnScreenItem,
  usePresentationState,
  usePresentTemporarySong,
} from '~/features/presentation'
import {
  PROPOSALS_PANEL_ID,
  ProposeButton,
  useProposalsWorkspacePanel,
} from '~/features/proposals'
import type { ScheduleItem } from '~/features/schedules'
import {
  AddSongToScheduleModal,
  getSchedulePassageTarget,
  liveProgramItemForSong,
  ScheduleLiveItemPanel,
  SchedulePanel,
  useScheduleFlatNavigation,
  useSelectedScheduleId,
} from '~/features/schedules'
import {
  LinkedItemGate,
  useAddressByUuid,
  useCopyAppLinkAction,
  useLocalId,
} from '~/features/shared-links'
import {
  type ExportFormat,
  ExportFormatModal,
  type SaveFormat,
  useSaveSongToFile,
} from '~/features/song-export'
import { useSongHistoryAction } from '~/features/song-history'
import {
  KeyLineEditDialog,
  type KeyLineEditDialogHandle,
} from '~/features/song-key'
import { useSubmitToLibraryAction } from '~/features/song-library'
import { useShareSongLinkAction } from '~/features/song-links'
import { SongMusicPanel } from '~/features/song-music/components/SongMusicPanel'
import {
  CategoryEditDialog,
  type CategoryEditDialogHandle,
  PreviewModeToggle,
  SameThemeModal,
  SongBookmarksPanel,
  SongControlPanel,
  SongEditor,
  SongLoadError,
  SongSlidesPanel,
  SongStageBoard,
  SongVersionsPanel,
} from '~/features/songs/components'
import { LastSongButton } from '~/features/songs/components/LastSongButton'
import type { SongEditorMode } from '~/features/songs/components/song-editor/SongEditorModeSwitch'
import {
  useAddBookmark,
  useHasMediaPreviewBackground,
  useIsLargeScreen,
  usePreviewMode,
  useRemoveBookmark,
  useResetPresentationCount,
  useSong,
  useSongBookmarks,
  useSongEditorLayout,
  useSongKeyboardShortcuts,
  useSongSlideSelectionKeyboard,
  useUndismissedSuggestionCount,
} from '~/features/songs/hooks'
import { useLastSongItem } from '~/features/songs/hooks/useLastSongItem'
import { useLastSongShown } from '~/features/songs/hooks/useLastSongShown'
import { warmSongPage } from '~/features/songs/loaders/warmSongPage'
import type { SongSlide } from '~/features/songs/types'
import { expandSongSlidesWithChoruses } from '~/features/songs/utils/expandSongSlides'
import { getSongOnScreen } from '~/features/songs/utils/getSongOnScreen'
import { preferredSongEditorMode } from '~/features/songs/utils/preferredSongEditorMode'
import {
  SONGS_SHOWN_PANEL_ID,
  useSongsShownWorkspacePanel,
} from '~/features/songs-shown'
import {
  OtherVersionNotice,
  useLibraryLoadingKnown,
  useMarkEntitySeen,
} from '~/features/sync'
import type { WorkspaceLayout, WorkspacePanel } from '~/features/workspace'
import {
  SIDE_PANEL_MAX_WIDTH,
  useDefaultLayoutMigration,
  useEditLayoutAction,
  useWorkspaceSection,
  Workspace,
} from '~/features/workspace'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { useIsPhone } from '~/hooks/useIsPhone'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { usePermissions } from '~/provider/permissions-provider'
import { CountBadge } from '~/ui/badge'
import { BackButton, HeaderBookmarkButton } from '~/ui/button'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import type { ActionMenuItem } from '~/ui/menu'
import { ActionMenu } from '~/ui/menu'
import { ConfirmModal } from '~/ui/modal'
import { PanelSheet } from '~/ui/modal/PanelSheet'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { PageHeader } from '~/ui/page'
import { useToast } from '~/ui/toast'

interface SongSearchParams {
  q?: string
  reset?: number
  aiSearchId?: number
  /** Open the song editor, on its slides or on its text. */
  edit?: SongEditorMode
}

/**
 * Where each panel starts out on the classic song page: verses on the left, the
 * control panel (with the live preview) in the middle with the song's music and
 * versions under it, and Marcaje / Istoric / Programe stacked on the right. Operators drag them
 * anywhere from there.
 */
const CLASSIC_WORKSPACE_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-1', panelIds: ['slides'] },
    { id: 'col-2', panelIds: ['control', 'music', 'versions'] },
    {
      id: 'col-3',
      panelIds: [
        'bookmarks',
        SONGS_SHOWN_PANEL_ID,
        PROPOSALS_PANEL_ID,
        'schedules',
      ],
    },
  ],
}

/**
 * The classic arrangement before Versiuni moved under the preview. A device
 * still arranged exactly like this never chose it, so it moves to the new
 * default (see `useDefaultLayoutMigration`).
 */
const PREVIOUS_CLASSIC_WORKSPACE_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-1', panelIds: ['slides'] },
    { id: 'col-2', panelIds: ['control'] },
    { id: 'col-3', panelIds: ['bookmarks', 'schedules', 'versions'] },
  ],
}

/** PowerPoint layout: the stage board takes the room, side panels ride along. */
const POWERPOINT_WORKSPACE_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-1', panelIds: ['stage'] },
    {
      id: 'col-2',
      panelIds: [
        'bookmarks',
        SONGS_SHOWN_PANEL_ID,
        PROPOSALS_PANEL_ID,
        'schedules',
        'music',
        'versions',
      ],
    },
  ],
}

export const Route = createFileRoute('/songs/$songId/')({
  component: SongPage,
  // A song's link (uuid) is looked up by the page itself.
  loader: ({ params }) => {
    const songId = Number(params.songId)
    if (songId > 0) return warmSongPage(songId)
  },
  validateSearch: (search: Record<string, unknown>): SongSearchParams => ({
    q: typeof search.q === 'string' ? search.q : undefined,
    reset:
      typeof search.reset === 'number'
        ? search.reset
        : typeof search.reset === 'string'
          ? parseInt(search.reset, 10) || undefined
          : undefined,
    aiSearchId:
      typeof search.aiSearchId === 'number'
        ? search.aiSearchId
        : typeof search.aiSearchId === 'string'
          ? parseInt(search.aiSearchId, 10) || undefined
          : undefined,
    edit:
      search.edit === 'slides' || search.edit === 'text'
        ? search.edit
        : undefined,
  }),
})

/**
 * The song page, or its editor while one is open (always, for a new song).
 * The address names it by this database's id or by the church's uuid
 * (a link from another device): the uuid is looked up first.
 */
function SongPage() {
  const { songId } = Route.useParams()
  const { edit, q } = Route.useSearch()
  const navigate = useNavigate()
  const local = useLocalId('songs', songId)
  if (songId === 'new') {
    return (
      <SongEditorPage songId={null} mode={edit ?? preferredSongEditorMode()} />
    )
  }
  return (
    <LinkedItemGate
      kind="songs"
      local={local}
      onBack={() => navigate({ to: '/songs', search: { q } })}
    >
      {(id) =>
        edit ? (
          <SongEditorPage songId={id} mode={edit} />
        ) : (
          <SongPreviewPage numericId={id} />
        )
      }
    </LinkedItemGate>
  )
}

function SongEditorPage({
  songId: id,
  mode,
}: {
  /** Null for a new song. */
  songId: number | null
  mode: SongEditorMode
}) {
  const navigate = useNavigate()
  const { songId } = Route.useParams()
  const { q, reset } = Route.useSearch()
  const isNew = id === null

  // The app's reset shortcut goes back to the song list from here too.
  useEffect(() => {
    if (reset) {
      navigate({
        to: '/songs',
        search: { reset, fromSong: true },
        replace: true,
      })
    }
  }, [reset, navigate])

  // Closing the editor leaves nothing of it in the history, so Back never
  // reopens it.
  const openList = useCallback(
    () => navigate({ to: '/songs', search: { q }, replace: true }),
    [navigate, q],
  )
  const { goBack } = usePageBack({ name: '', open: openList })
  const isPhone = useIsPhone()
  const openedFromSong = usePageBefore()?.pathname === `/songs/${songId}`
  // To the song; on a phone, to the page the editor was opened from.
  const backToSong = useCallback(() => {
    if (isPhone || openedFromSong) goBack()
    else {
      navigate({
        to: '/songs/$songId',
        params: { songId },
        search: { q },
        replace: true,
      })
    }
  }, [isPhone, openedFromSong, goBack, navigate, songId, q])

  return (
    <PagePermissionGuard permission={isNew ? 'songs.create' : 'songs.edit'}>
      <SongEditor
        songId={id}
        initialMode={mode}
        onClose={isNew ? goBack : backToSong}
        onCreated={(id) =>
          navigate({
            to: '/songs/$songId',
            params: { songId: String(id) },
            search: { q },
            replace: true,
          })
        }
        onDeleted={openList}
      />
    </PagePermissionGuard>
  )
}

function SongPreviewPage({ numericId }: { numericId: number }) {
  const { t } = useTranslation('songs')
  const { t: tSchedules } = useTranslation('schedules')
  const { t: tSidebar } = useTranslation('sidebar')
  const { t: tProposals } = useTranslation('proposals')
  const { t: tMusic } = useTranslation('music')
  const navigate = useNavigate()
  const { hasPermission } = usePermissions()
  const canEditSong = hasPermission('songs.edit')
  const canSetKey = hasPermission('song_key.edit')
  const canAddToProgram = hasPermission('programs.edit')
  const canPresent = useCanPresent()
  // Who may not see the screens (Public) gets no preview of them: the
  // slides take its place.
  const canSeeScreen = useCanSeeScreen()
  const [editorLayout, setEditorLayout] = useSongEditorLayout()
  useDefaultLayoutMigration('song-detail', PREVIOUS_CLASSIC_WORKSPACE_LAYOUT)
  // Dedicated song-versions perms — split so an admin can grant view +
  // CRUD on versions independently of the song's CRUD rights. The boot-time
  // migration `add-song-versions-permissions` backfills these onto users
  // and roles that already had the equivalent `songs.{view|create|edit|delete}`,
  // so this gate is backward-compatible.
  const canViewSongVersions = hasPermission('song_versions.view')
  const canAddSongVersion = hasPermission('song_versions.create')
  const canEditSongVersion = hasPermission('song_versions.edit')
  const canDeleteSongVersion = hasPermission('song_versions.delete')
  // The Programe panel reads schedules and edits their items (sung marker,
  // remove), so it needs both program perms to be useful.
  const canViewSchedules =
    hasPermission('programs.view') && hasPermission('programs.edit')
  const { songId } = Route.useParams()
  const {
    q: searchQuery,
    reset,
    aiSearchId,
  } = useSearch({
    from: '/songs/$songId/',
  })

  // Handle reset from keyboard shortcut - redirect to song list with reset
  useEffect(() => {
    if (reset) {
      navigate({
        to: '/songs',
        search: { reset, fromSong: true },
        replace: true,
      })
    }
  }, [reset, navigate])
  const isValidSongId = numericId > 0

  // Opening a song reviews its "updated elsewhere" sync badge.
  useMarkEntitySeen('song', Number.isNaN(numericId) ? null : numericId)

  const songQuery = useSong(isValidSongId ? numericId : null)
  const { data: song, isLoading, isError } = songQuery
  useAddressByUuid(
    'songs',
    songId,
    song,
    useCallback(
      (uuid: string) =>
        navigate({
          to: '/songs/$songId',
          params: { songId: uuid },
          search: true,
          replace: true,
        }),
      [navigate],
    ),
  )
  const copyAppLink = useCopyAppLinkAction('songs', song?.uuid)
  // Only the server saying "no such song" (null) means missing. A failed or
  // slow load is not: it gets a retry instead (T-096). Nor is a song asked
  // for while the church's library still arrives (a link opened on a new
  // browser): it waits, and loads again once the library is in.
  const libraryLoading = useLibraryLoadingKnown()
  const isSongMissing =
    !isValidSongId ||
    (song === null && libraryLoading !== null && !libraryLoading.church)
  const queryClient = useQueryClient()
  const presentTemporarySong = usePresentTemporarySong()
  const navigateTemporary = useNavigateTemporary()
  const clearTemporary = useClearTemporaryContent()
  const { data: presentationState } = usePresentationState()
  // The Programe panel in the right column owns the program selection; when the
  // projector is showing a step of THAT program, this page's next/prev has to
  // walk the program rather than just this song.
  const selectedScheduleId = useSelectedScheduleId()
  const scheduleNav = useScheduleFlatNavigation({
    scheduleId: canViewSchedules ? selectedScheduleId : null,
  })
  const isScheduleLive = scheduleNav.isScheduleLive
  const { saveSong, isPending: isSaving } = useSaveSongToFile()
  const resetPresentationCount = useResetPresentationCount()
  const songHistory = useSongHistoryAction(numericId, song?.title ?? '')
  const submitToLibrary = useSubmitToLibraryAction(numericId, song?.title ?? '')
  const shareLink = useShareSongLinkAction(numericId)
  const addBookmarkMutation = useAddBookmark()
  const removeBookmarkMutation = useRemoveBookmark()
  const { data: bookmarks = [] } = useSongBookmarks()
  const { showToast } = useToast()

  const [showAddToScheduleModal, setShowAddToScheduleModal] = useState(false)
  const [showAddBookmarksToScheduleModal, setShowAddBookmarksToScheduleModal] =
    useState(false)
  const [bookmarkSongIds, setBookmarkSongIds] = useState<number[]>([])
  const [showExportFormatModal, setShowExportFormatModal] = useState(false)
  const [showResetCountConfirm, setShowResetCountConfirm] = useState(false)
  const isLargeScreen = useIsLargeScreen()
  const proposalsPanel = useProposalsWorkspacePanel(
    'song-detail',
    isLargeScreen,
  )
  // A phone shows the slides alone, between the header and the controls: no
  // preview, so nothing is asked about the screens and no slide is staged.
  const isPhone = useIsPhone()
  // A phone opens the song's versions from its ⋯ menu, in a sheet; a song
  // opened from them shows its own lyrics.
  const [phonePanel, setPhonePanel] = useState<'versions' | 'music' | null>(
    null,
  )
  useEffectOnChange(() => setPhonePanel(null), [numericId])
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0)
  // Preview mode (persisted globally): when ON, clicking a verse stages it in
  // the local stage instead of projecting. `stagedSlideIndex` is the slide
  // staged (indigo) but not yet projected. Off on a phone, with no stage.
  const { previewMode: previewModeChoice, togglePreviewMode } = usePreviewMode()
  const previewMode = previewModeChoice && !isPhone
  const [stagedSlideIndex, setStagedSlideIndex] = useState<number | null>(null)
  // Which sections the bar beside the page shows. Persisted per device, so the
  // operator's choice carries over to the next song they open. Where the
  // sections *sit* is owned by the workspace, not by this page.
  const bookmarksSection = useWorkspaceSection(
    'song-detail:bookmarks-open',
    Bookmark,
    true,
  )
  // Programe and Istoric start hidden: more sections would shrink the ones
  // operators already rely on.
  const schedulesSection = useWorkspaceSection(
    'song-detail:schedules-open',
    CalendarDays,
    false,
  )
  const versionsSection = useWorkspaceSection(
    'song-detail:versions-open',
    Layers,
    true,
  )
  const musicSection = useWorkspaceSection(
    'song-detail:music-open',
    Music,
    true,
  )
  const canUseMusic = useCanUseMusic()
  const [showSameThemeModal, setShowSameThemeModal] = useState(false)
  // Plain black behind the lyrics in this page's previews (both layouts), so
  // they are easy to read. Never changes what the screens show. Only an image
  // or a video has anything to hide: without one the "More" menu drops the
  // option and the previews show the colour, while the saved choice waits for
  // the next song that has one.
  const [hideBackgroundChoice, setHideBackgroundChoice] = usePersistedBoolean(
    'song-detail:hide-background',
    false,
  )
  const hasMediaPreviewBackground = useHasMediaPreviewBackground(
    song?.background ?? null,
    !isPhone,
  )
  const hidePreviewBackground =
    hideBackgroundChoice && hasMediaPreviewBackground
  const keyLineDialogRef = useRef<KeyLineEditDialogHandle>(null)
  const categoryDialogRef = useRef<CategoryEditDialogHandle>(null)

  // Feeds the Versions section's "+N" and its button's badge in the bar, for
  // unread suggestions. We deliberately do NOT show the section on songs that
  // have new suggestions: whether it is shown is a persisted choice that must
  // carry across song navigation. The badge alone flags that there's something
  // new to look at, without fighting that choice.
  const undismissedSuggestionCount = useUndismissedSuggestionCount(numericId)

  // Expanded slides (with auto-inserted choruses) — used for navigation bounds
  // and to build the staged preview content faithfully (same shape the server
  // produces for a presented temporary song).
  const expandedSlides = useMemo(
    () => (song ? expandSongSlidesWithChoruses(song.slides) : []),
    [song],
  )
  const expandedSlidesCount = expandedSlides.length

  // The locally staged slide, shaped as temporary song content for the shared
  // presentation hook. Drives the stage (LivePreview) without projecting.
  const stagedPreviewContent = useMemo<TemporaryContent | null>(() => {
    if (
      !previewMode ||
      stagedSlideIndex === null ||
      !song ||
      stagedSlideIndex < 0 ||
      stagedSlideIndex >= expandedSlides.length
    ) {
      return null
    }
    return {
      type: 'song',
      data: {
        songId: song.id,
        title: song.title,
        keyLine: song.keyLine,
        slides: expandedSlides.map((s, idx) => ({
          id: s.id,
          content: s.content,
          chords: s.chords,
          sortOrder: idx,
          styleOverrides: s.styleOverrides,
        })),
        currentSlideIndex: stagedSlideIndex,
        background: song.background,
      },
    }
  }, [previewMode, stagedSlideIndex, song, expandedSlides])

  const backToSongList = useCallback(() => {
    navigate({
      to: '/songs',
      search: { fromSong: true, q: searchQuery || undefined },
      replace: true,
    })
  }, [navigate, searchQuery])

  // A deleted song: say so and go back to the list, refreshed so it drops out.
  useEffect(() => {
    if (!isSongMissing) return
    // Clear last visited to prevent navigation loop
    clearSectionLastVisited('songs')
    queryClient.invalidateQueries({ queryKey: ['songs'] })
    showToast(t('messages.notFound'), 'error')
    backToSongList()
  }, [isSongMissing, queryClient, showToast, t, backToSongList])

  // Save last visited song to localStorage
  useEffect(() => {
    if (song && !isLoading) {
      setSongsLastVisited({
        songId: numericId,
        searchQuery: searchQuery || undefined,
        aiSearchId,
      })
    }
  }, [song, isLoading, numericId, searchQuery, aiSearchId])

  // Get the currently presented slide index from presentation state
  const presentedSlideIndex =
    presentationState?.temporaryContent?.type === 'song' &&
    presentationState.temporaryContent.data.songId === numericId
      ? presentationState.temporaryContent.data.currentSlideIndex
      : null

  // Whether THIS song is the one currently being projected (live and visible).
  // While it is, a click drives the live projection (like the arrows); when a
  // different song is live (or nothing is), a click only stages locally.
  const isThisSongLive =
    presentedSlideIndex !== null && !(presentationState?.isHidden ?? true)
  // Something else on the screens: previous and next move that instead.
  const isOtherLive =
    !isThisSongLive &&
    !!presentationState?.temporaryContent &&
    !presentationState.isHidden

  // Default the staged slide whenever Preview mode turns on (or the song
  // changes while it's on) so the small stage immediately shows text: the live
  // slide if any, otherwise the selected one. Turning Preview off clears it.
  // Deliberately keyed only on previewMode/numericId (not the indices) so this
  // doesn't re-stage on every navigation — those are read as current values.
  useEffectOnChange(() => {
    if (!previewMode) {
      setStagedSlideIndex(null)
      return
    }
    setStagedSlideIndex(presentedSlideIndex ?? selectedSlideIndex)
  }, [previewMode, numericId])

  /**
   * Projects one slide of this song. While the selected program is on the
   * projector and holds this song, the slide goes up *as a step of that
   * program*, so the program keeps its place and next carries on into whatever
   * follows the song. Otherwise the song goes up on its own. Nothing for
   * who may not present: their clicks only read the slides.
   */
  const presentSlide = useCallback(
    async (index: number) => {
      if (!canPresent) return
      const programItem = liveProgramItemForSong(scheduleNav, numericId)
      if (programItem) {
        await scheduleNav.presentSongSlide(programItem, index)
        return
      }
      await presentTemporarySong.mutateAsync({
        songId: numericId,
        slideIndex: index,
      })
    },
    [canPresent, scheduleNav, numericId, presentTemporarySong],
  )

  const handleSlideClick = useCallback(
    async (_slide: SongSlide, index: number) => {
      // Preview mode: a single click only stages the slide locally — UNLESS
      // this song is the one currently being projected, in which case the click
      // also drives the live projection (so clicks behave like the arrows once
      // you're live on this song). A different song stays untouched on screen.
      if (previewMode && !isThisSongLive) {
        setStagedSlideIndex(index)
        return
      }
      setStagedSlideIndex(null)
      await presentSlide(index)
    },
    [previewMode, isThisSongLive, presentSlide],
  )

  // A double-click, or "Present" in a slide's menu, projects the slide now,
  // in preview mode too. Keep the stage showing it until the projection lands,
  // then clear (live now mirrors it).
  const handleSlideProject = useCallback(
    async (_slide: SongSlide, index: number) => {
      await presentSlide(index)
      setStagedSlideIndex(null)
    },
    [presentSlide],
  )

  // Project the currently staged slide (Afișează button).
  const handleProjectStaged = useCallback(async () => {
    if (stagedSlideIndex === null) return
    await presentSlide(stagedSlideIndex)
    setStagedSlideIndex(null)
  }, [stagedSlideIndex, presentSlide])

  const backToList = useCallback(() => {
    // Clear last visited so returning from another page shows the list
    // (not the song we just navigated away from)
    clearSectionLastVisited('songs')

    navigate({
      to: '/songs',
      search: {
        fromSong: true,
        q: searchQuery || undefined,
        selectedSongId: numericId,
        aiSearchId: aiSearchId || undefined,
      },
      replace: true,
    })
  }, [navigate, searchQuery, numericId, aiSearchId])
  // Back goes where the song was opened from (the list, a program, a verse);
  // the list still highlights this song, the one last visited.
  const { destination: backDestination, goBack: handleGoBack } = usePageBack({
    name: tSidebar('navigation.songs'),
    open: backToList,
  })

  const handlePrevSlide = useCallback(async () => {
    // Walking a program: step back through the program's own running order, so
    // the first slide of a song reaches the last verse of what came before it.
    if (isScheduleLive) {
      await scheduleNav.goPrev()
      return
    }
    // Don't gate on the client's (possibly-lagging) slide index — a fast
    // next→prev on a presenter remote would otherwise no-op because the local
    // index hasn't caught up yet. The server clamps prev at the first slide
    // (it never closes on prev), so this is safe.
    if (presentedSlideIndex !== null) {
      await navigateTemporary.mutateAsync({ direction: 'prev' })
    }
  }, [isScheduleLive, scheduleNav, presentedSlideIndex, navigateTemporary])

  const handleNextSlide = useCallback(async () => {
    // Walking a program: past the song's last slide comes the next program
    // item, not the end of the presentation.
    if (isScheduleLive) {
      await scheduleNav.goNext()
      return
    }
    // Allow navigation even on last slide - server will end presentation
    if (presentedSlideIndex !== null) {
      await navigateTemporary.mutateAsync({ direction: 'next' })
    }
  }, [isScheduleLive, scheduleNav, presentedSlideIndex, navigateTemporary])

  const handleHidePresentation = useCallback(async () => {
    // Hiding keeps the operator on the slide that was live: it stays selected
    // (and, with Preview mode on, staged), so showing again resumes there
    // instead of from the first slide.
    if (presentedSlideIndex !== null) {
      setSelectedSlideIndex(presentedSlideIndex)
      if (previewMode) setStagedSlideIndex(presentedSlideIndex)
    }
    await clearTemporary.mutateAsync()
  }, [previewMode, presentedSlideIndex, clearTemporary])

  const handleEdit = useCallback(() => {
    navigate({
      to: '/songs/$songId',
      params: { songId },
      search: { q: searchQuery, edit: preferredSongEditorMode() },
    })
  }, [navigate, songId, searchQuery])

  // Every bookmark row for this song. A song may be bookmarked more than once,
  // so this is a list rather than a flag.
  const songBookmarks = useMemo(
    () => bookmarks.filter((b) => b.songId === numericId),
    [bookmarks, numericId],
  )
  const isBookmarked = songBookmarks.length > 0

  /**
   * The toolbar icon reads as "this song is in Marcaje", so it stays a strict
   * toggle: pressing it when bookmarked clears every copy. The song list's own
   * per-row bookmark button follows the same rule; extra copies of one song are
   * an explicit Marcaje-panel operation, never a side effect of pressing a
   * button that looks like an on/off switch.
   */
  const handleToggleBookmark = useCallback(() => {
    // A negative id is a row the optimistic add hasn't heard back from the
    // server for yet — pressing again before that round trip lands would
    // fire a DELETE for an id the server has never seen, so no-op instead;
    // the icon is already showing the right (optimistic) state.
    if (songBookmarks.some((b) => b.id < 0)) return
    if (isBookmarked) {
      for (const bookmark of songBookmarks) {
        removeBookmarkMutation.mutate(bookmark.id)
      }
    } else {
      addBookmarkMutation.mutate(numericId)
    }
  }, [
    isBookmarked,
    songBookmarks,
    numericId,
    addBookmarkMutation,
    removeBookmarkMutation,
  ])

  const handleSongAddedToSchedule = useCallback(
    (scheduleId: number) => {
      navigate({
        to: '/schedules/$scheduleId',
        params: { scheduleId: String(scheduleId) },
      })
    },
    [navigate],
  )

  const handleOpenExportModal = useCallback(() => {
    setShowExportFormatModal(true)
  }, [])

  const handleOpenKeyLineDialog = useCallback(() => {
    if (song) {
      keyLineDialogRef.current?.open(song)
    }
  }, [song])

  const handleOpenCategoryDialog = useCallback(() => {
    if (song) {
      categoryDialogRef.current?.open(song)
    }
  }, [song])

  const handleResetPresentationCount = useCallback(async () => {
    if (!song) return
    setShowResetCountConfirm(false)
    await resetPresentationCount.mutateAsync(song.id)
    showToast(t('messages.presentationCountReset'), 'success')
  }, [song, resetPresentationCount, showToast, t])

  const saveSongAs = useCallback(
    async (format: SaveFormat) => {
      if (!song) return

      const outcome = await saveSong(song, format)
      if (outcome === 'saved') {
        showToast(t('messages.savedToFile'), 'success')
      } else if (outcome === 'failed') {
        showToast(t('messages.saveToFileFailed'), 'error')
      }
    },
    [song, saveSong, showToast, t],
  )

  const handleExportFormatConfirm = useCallback(
    (format: ExportFormat) => {
      setShowExportFormatModal(false)
      return saveSongAs(format)
    },
    [saveSongAs],
  )

  // Present the selected slide
  const handlePresentSelectedSlide = useCallback(async () => {
    if (
      song &&
      selectedSlideIndex >= 0 &&
      selectedSlideIndex < expandedSlidesCount
    ) {
      await presentSlide(selectedSlideIndex)
    }
  }, [song, selectedSlideIndex, expandedSlidesCount, presentSlide])

  // In PowerPoint mode the stage board owns keyboard navigation (arrows must
  // move the canvas selection too), so the classic-page handlers stand down to
  // avoid double navigation on the shared keyboard registry.
  const classicKeyboard = editorLayout !== 'powerpoint'

  // Keyboard shortcuts for when a slide is presented
  // Also armed while a step of the selected program is live even though it is
  // not this song — that is exactly when next has to cross into the next item.
  useSongKeyboardShortcuts({
    onNextSlide: handleNextSlide,
    onPreviousSlide: handlePrevSlide,
    onHidePresentation: handleHidePresentation,
    enabled:
      canPresent &&
      classicKeyboard &&
      (presentedSlideIndex !== null || isScheduleLive),
  })

  // Keyboard navigation for slide selection when nothing is presented
  const escapeGoesBack =
    classicKeyboard && presentedSlideIndex === null && !isScheduleLive
  useSongSlideSelectionKeyboard({
    slidesCount: expandedSlidesCount,
    selectedSlideIndex,
    onSelectSlide: setSelectedSlideIndex,
    onPresentSlide: handlePresentSelectedSlide,
    onGoBack: handleGoBack,
    enabled: escapeGoesBack,
  })

  // The page's own "show the selected slide" shortcut (Settings → Shortcuts →
  // Songs). In PowerPoint mode the stage board answers it instead.
  usePageShortcutEvent(
    'songs',
    'showSlide',
    handlePresentSelectedSlide,
    classicKeyboard,
  )

  // Another song takes this one's place in the history: Back from it goes to
  // the song search (or the program) too, not through every song opened.
  const openOtherSong = useCallback(
    (otherSongId: number) => {
      navigate({
        to: '/songs/$songId',
        params: { songId: String(otherSongId) },
        search: { q: searchQuery || undefined, aiSearchId },
        replace: true,
      })
    },
    [navigate, searchQuery, aiSearchId],
  )

  const songsShownPanel = useSongsShownWorkspacePanel({
    workspaceId: 'song-detail',
    isLargeScreen,
    startsShown: false,
    activeSongId: numericId,
    onOpenSong: openOtherSong,
  })

  const handleAddAllBookmarksToSchedule = useCallback(() => {
    setBookmarkSongIds(bookmarks.map((b) => b.songId))
    setShowAddBookmarksToScheduleModal(true)
  }, [bookmarks])

  // Another song on the screen: the header offers the way to it.
  const songOnScreen = getSongOnScreen(presentationState)
  const otherSongOnScreen =
    songOnScreen && songOnScreen.songId !== numericId
      ? {
          itemLabel: songOnScreen.title,
          onOpen: () => openOtherSong(songOnScreen.songId),
          testId: 'song-open-on-screen',
        }
      : null
  // None on the screens: the way back to the one shown last, if another.
  const lastSongShown = useLastSongShown()
  const otherLastSong =
    presentationState &&
    !songOnScreen &&
    lastSongShown &&
    lastSongShown.id !== numericId
      ? {
          title: lastSongShown.title,
          onOpen: () => openOtherSong(lastSongShown.id),
          testId: 'song-open-last',
        }
      : null
  const openOnScreenItem = useOpenOnScreenItem(otherSongOnScreen)
  // Below 1536px the title needs the header's room: it is in the menu.
  const lastSongInHeader = useMediaQuery('(min-width: 1536px)')
  const lastSongItem = useLastSongItem(lastSongInHeader ? null : otherLastSong)

  /**
   * "Vezi si versete" is on and a verse row was clicked — jump into the Bible
   * module at that exact passage.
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

  const handleOpenSchedule = useCallback(
    (scheduleId: number) => {
      navigate({
        to: '/schedules/$scheduleId',
        params: { scheduleId: String(scheduleId) },
      })
    },
    [navigate],
  )

  // The two editor layouts keep their arrangements apart, so the action follows
  // whichever workspace is on screen. It has to be built up here with the other
  // hooks: the loading branch below returns before the rest of the page runs.
  const editLayoutAction = useEditLayoutAction(
    editorLayout === 'powerpoint' && canEditSong
      ? 'song-detail-powerpoint'
      : 'song-detail',
  )

  if (!song) {
    if (isError) {
      return (
        <SongLoadError
          isRetrying={songQuery.isFetching}
          onRetry={() => songQuery.refetch()}
          onBack={backToSongList}
        />
      )
    }
    return (
      <div className="flex items-center justify-center h-full" data-app-pending>
        <Loader2 className="w-6 h-6 animate-spin text-fg-hint" />
      </div>
    )
  }

  const canNavigatePrev = isScheduleLive
    ? scheduleNav.canNavigatePrev
    : presentedSlideIndex !== null && presentedSlideIndex > 0
  // Allow navigating next even on last slide - server will end presentation
  const canNavigateNext = isScheduleLive
    ? scheduleNav.canNavigateNext
    : presentedSlideIndex !== null

  /**
   * While a program step is live the left rail follows the projector rather
   * than this song — except when the live step IS a slide of this song, where
   * the song's own list already shows it (and keeps its edit mode and font
   * controls).
   */
  const liveProgramItem = isScheduleLive
    ? scheduleNav.flatItems[scheduleNav.currentFlatIndex]?.item
    : undefined
  const showsLiveProgramItem =
    !!liveProgramItem &&
    !(
      liveProgramItem.itemType === 'song' &&
      liveProgramItem.songId === numericId
    )

  const isPowerpointLayout =
    editorLayout === 'powerpoint' && canEditSong && !isPhone

  // On a computer the right column's accordion section; on a phone the sheet
  // the ⋯ menu opens, which `onClose` closes.
  const renderVersionsPanel = (onClose?: () => void) => (
    <SongVersionsPanel
      songId={song.id}
      songTitle={song.title}
      currentSong={{
        hymnNumber: song.hymnNumber,
        author: song.author,
        keyLine: song.keyLine,
        categoryName: song.category?.name ?? null,
      }}
      canAdd={canAddSongVersion}
      canEdit={canEditSongVersion}
      canDelete={canDeleteSongVersion}
      onHide={isLargeScreen ? () => versionsSection.setShown(false) : undefined}
      onShowSameTheme={() => setShowSameThemeModal(true)}
      onClose={onClose}
      attentionBadge={
        undismissedSuggestionCount > 0 ? `+${undismissedSuggestionCount}` : null
      }
    />
  )

  const renderMusicPanel = (onClose?: () => void) => (
    <SongMusicPanel
      songId={song.id}
      songTitle={song.title}
      onHide={isLargeScreen ? () => musicSection.setShown(false) : undefined}
      onClose={onClose}
    />
  )

  // Marcaje / Istoric / Propuneri / Programe / Muzică / Versiuni: side panels on a computer,
  // tabs under the verses on a tablet, where each is always open (the tab is
  // the toggle). An unavailable panel keeps its stored slot for when it
  // returns.
  const sidePanels: WorkspacePanel[] = [
    {
      id: 'bookmarks',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: t('bookmarks.title'),
      section: bookmarksSection,
      render: () => (
        <SongBookmarksPanel
          onSelectSong={(bookmark) => openOtherSong(bookmark.songId)}
          onAddAllToSchedule={
            bookmarks.length > 0 ? handleAddAllBookmarksToSchedule : undefined
          }
          activeSongId={song.id}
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
      available: canViewSchedules,
      section: schedulesSection,
      render: () => (
        <SchedulePanel
          activeSongId={song.id}
          onSelectSong={openOtherSong}
          onSelectPassage={handleSchedulePassageClick}
          onOpenSchedule={handleOpenSchedule}
          // Marcaje sits right above this panel here too, so a song can be
          // carried from one into the selected program without leaving the
          // page.
          acceptsSongDrop
          onAddAllBookmarks={
            bookmarks.length > 0 ? handleAddAllBookmarksToSchedule : undefined
          }
          onHide={
            isLargeScreen ? () => schedulesSection.setShown(false) : undefined
          }
        />
      ),
    },
    {
      id: 'music',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: tMusic('songs.panel.title'),
      available: canUseMusic,
      section: musicSection,
      // Its title row and a file: the preview above it keeps its size.
      defaultSize: '14%',
      openMinHeight: 100,
      render: () => renderMusicPanel(),
    },
    {
      id: 'versions',
      maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
      title: isLargeScreen ? t('versions.title') : t('layout.versionsTab'),
      available: canViewSongVersions,
      section: {
        ...versionsSection,
        badge: (
          <CountBadge
            count={undismissedSuggestionCount}
            size="small"
            testId="versions-bar-count"
          />
        ),
      },
      render: () => renderVersionsPanel(),
    },
  ]

  // The slides fill their slot and scroll inside it, following what is live,
  // on a computer and on a phone; on a tablet they grow and the page scrolls.
  const slidesFillSlot = isLargeScreen || isPhone
  // A phone has no preview on this page, so the chords this user sees in the
  // control room's (a tap on the live picture opens it) are chosen here.
  const phoneChords = isPhone && canSeeScreen && (
    <ChordVersionPicker songId={numericId} />
  )
  const slidesPanel: WorkspacePanel = {
    id: 'slides',
    title: isLargeScreen ? t('preview.slides') : t('layout.versesTab'),
    render: () => (
      <div
        className={`overflow-hidden rounded-xl border border-line bg-panel ${
          slidesFillSlot ? 'relative h-full' : ''
        }`}
      >
        <div className={`p-3 ${slidesFillSlot ? 'absolute inset-0' : ''}`}>
          {showsLiveProgramItem ? (
            <ScheduleLiveItemPanel
              nav={scheduleNav}
              headerAction={phoneChords}
            />
          ) : (
            <SongSlidesPanel
              toolbarAction={phoneChords}
              song={song}
              presentedSlideIndex={isThisSongLive ? presentedSlideIndex : null}
              selectedSlideIndex={selectedSlideIndex}
              isLoading={isLoading}
              onSlideClick={handleSlideClick}
              previewMode={previewMode}
              stagedSlideIndex={stagedSlideIndex}
              onPresentSlide={handleSlideProject}
            />
          )}
        </div>
      </div>
    ),
  }

  // The control panel comes first in this list only because that is the order
  // panels stack in on a phone; on desktop the workspace layout decides.
  const workspacePanels: WorkspacePanel[] = isPowerpointLayout
    ? [
        {
          id: 'stage',
          title: t('layout.stage'),
          render: () => (
            <SongStageBoard
              song={song}
              scheduleNav={scheduleNav}
              onPresentSlide={presentSlide}
              hideBackground={hidePreviewBackground}
            />
          ),
        },
        ...sidePanels,
      ]
    : [
        {
          id: 'control',
          title: t('layout.controlPanel'),
          defaultSize: '62%',
          // The preview stays readable however many panels open under it.
          openMinHeight: 300,
          pinned: true,
          available: canSeeScreen,
          render: () =>
            isLargeScreen ? (
              <SongControlPanel
                songId={numericId}
                onPrevSlide={handlePrevSlide}
                onNextSlide={handleNextSlide}
                canNavigatePrev={canNavigatePrev}
                canNavigateNext={canNavigateNext}
                isNavigating={navigateTemporary.isPending}
                previewMode={previewMode}
                onTogglePreviewMode={togglePreviewMode}
                previewContent={stagedPreviewContent}
                canProject={
                  previewMode &&
                  stagedSlideIndex !== null &&
                  stagedSlideIndex !== presentedSlideIndex
                }
                onProject={handleProjectStaged}
                isProjecting={presentTemporarySong.isPending}
                onHide={handleHidePresentation}
                isHiding={clearTemporary.isPending}
                hideBackground={hidePreviewBackground}
              />
            ) : (
              <PhoneStage
                testId="song-phone-stage"
                headerActions={
                  <>
                    {canPresent && (
                      <PreviewModeToggle
                        previewMode={previewMode}
                        onTogglePreviewMode={togglePreviewMode}
                      />
                    )}
                    <ChordVersionPicker songId={numericId} />
                  </>
                }
                previewContent={stagedPreviewContent}
                hideBackground={hidePreviewBackground}
                hideClock
              />
            ),
        },
        slidesPanel,
        ...sidePanels,
      ]

  /**
   * Page-level actions live behind one labelled menu: a menu row carries the
   * icon, a real label and a one-line hint, so they stay one click away without
   * a wall of coloured squares. Marking the song, adding it to a program and
   * setting its key are used during a service, so those sit beside the menu
   * instead.
   */
  const actionMenuItems: ActionMenuItem[] = [
    ...(isPhone ? openOnScreenItem : []),
    ...lastSongItem,
    // A phone's title line has room for the bookmark only: adding to a
    // program and setting the key open from here.
    ...(isPhone && canAddToProgram
      ? [
          {
            id: 'add-to-schedule',
            label: t('actions.addToSchedule'),
            description: t('actionsMenu.addToScheduleDescription'),
            icon: <CalendarPlus size={16} strokeWidth={1.5} />,
            onSelect: () => setShowAddToScheduleModal(true),
            testId: 'song-add-to-schedule',
          },
        ]
      : []),
    ...(isPhone && canSetKey
      ? [
          {
            id: 'set-key-line',
            label: t('actions.setKeyLine'),
            description: t('actionsMenu.setKeyLineDescription'),
            icon: <Music size={16} strokeWidth={1.5} />,
            onSelect: handleOpenKeyLineDialog,
            testId: 'song-set-key-line',
          },
        ]
      : []),
    // A phone has no right column: the versions open from here, in a sheet.
    ...(isPhone && canViewSongVersions
      ? [
          {
            id: 'versions',
            label:
              undismissedSuggestionCount > 0
                ? `${t('versions.title')} +${undismissedSuggestionCount}`
                : t('versions.title'),
            description: t('actionsMenu.versionsDescription'),
            icon: <Layers size={16} strokeWidth={1.5} />,
            onSelect: () => setPhonePanel('versions'),
            testId: 'song-versions',
          },
        ]
      : []),
    ...(isPhone && canUseMusic
      ? [
          {
            id: 'music',
            label: tMusic('songs.panel.title'),
            description: tMusic('songs.panel.description'),
            icon: <FileMusic size={16} strokeWidth={1.5} />,
            onSelect: () => setPhonePanel('music'),
            testId: 'song-music',
          },
        ]
      : []),
    {
      id: 'save-to-file',
      label: t('actions.saveToFile'),
      description: t('actionsMenu.saveToFileDescription'),
      icon: <Download size={16} strokeWidth={1.5} />,
      disabled: isSaving,
      onSelect: handleOpenExportModal,
      testId: 'song-save-to-file',
    },
    {
      id: 'export-pdf',
      label: t('actions.exportPdf'),
      description: t('actionsMenu.exportPdfDescription'),
      icon: <FileText size={16} strokeWidth={1.5} />,
      disabled: isSaving,
      onSelect: () => saveSongAs('pdf'),
      testId: 'song-export-pdf',
    },
    {
      id: 'export-docx',
      label: t('actions.exportDocx'),
      description: t('actionsMenu.exportDocxDescription'),
      icon: <FileText size={16} strokeWidth={1.5} />,
      disabled: isSaving,
      onSelect: () => saveSongAs('docx'),
      testId: 'song-export-docx',
    },
    ...(hasMediaPreviewBackground
      ? [
          {
            id: 'hide-background',
            label: t('preview.hideBackground'),
            description: t('actionsMenu.hideBackgroundDescription'),
            icon: <ImageOff size={16} strokeWidth={1.5} />,
            active: hidePreviewBackground,
            onSelect: () => setHideBackgroundChoice(!hideBackgroundChoice),
            testId: 'song-preview-hide-background',
          },
        ]
      : []),
    ...(canEditSong
      ? [
          {
            id: 'toggle-layout',
            label: t('stageEditor.toggleLayout'),
            description: t('actionsMenu.toggleLayoutDescription'),
            icon: <Projector size={16} strokeWidth={1.5} />,
            active: editorLayout === 'powerpoint',
            onSelect: () =>
              setEditorLayout(
                editorLayout === 'powerpoint' ? 'normal' : 'powerpoint',
              ),
            testId: 'song-toggle-layout',
          },
        ]
      : []),
    {
      id: 'same-theme',
      label: t('sameTheme.title'),
      description: t('sameTheme.menuDescription'),
      icon: <Compass size={16} strokeWidth={1.5} />,
      onSelect: () => setShowSameThemeModal(true),
      testId: 'song-same-theme',
    },
    ...(songHistory.menuItem ? [songHistory.menuItem] : []),
    ...(song ? [shareLink.menuItem] : []),
    ...(copyAppLink ? [copyAppLink] : []),
    ...(submitToLibrary.menuItem ? [submitToLibrary.menuItem] : []),
    // Panels only form movable columns on a large screen; on a phone they are
    // a plain stack, so there is nothing to rearrange.
    ...(isLargeScreen ? [editLayoutAction] : []),
  ]

  const hasSongFacts =
    !!song.category?.name || (song.presentationCount ?? 0) > 0 || !!song.keyLine

  return (
    <div
      // A phone's page fits the screen: the header stays, the slides scroll.
      // Clipped, not hidden: a hidden overflow would be what the header sticks
      // to, and it would sit lower than on the Bible.
      data-fits-page={isPhone || undefined}
      className="flex flex-col gap-4 h-full max-md:overflow-clip lg:overflow-hidden"
    >
      <PageHeader
        back={
          <BackButton
            destination={backDestination}
            onClick={handleGoBack}
            escapeGoesBack={escapeGoesBack && expandedSlidesCount > 0}
            testId="song-back"
          />
        }
        title={song.title}
        meta={
          hasSongFacts && (
            // On a phone the first fact's text starts under the title's.
            <div className="-ml-1.5 flex items-center md:contents">
              {song.category?.name && (
                <button
                  type="button"
                  onClick={handleOpenCategoryDialog}
                  disabled={!canEditSong}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs transition-colors enabled:hover:bg-hover text-fg-hint max-md:min-w-0"
                  data-tooltip={
                    canEditSong ? t('categoryDialog.title') : undefined
                  }
                >
                  <Tag className="w-3 h-3 shrink-0" />
                  <span className="max-md:truncate">{song.category.name}</span>
                </button>
              )}
              {song.presentationCount !== undefined &&
                song.presentationCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowResetCountConfirm(true)}
                    disabled={!canEditSong}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs transition-colors enabled:hover:bg-hover text-fg-hint tabular-nums shrink-0"
                    data-tooltip={
                      canEditSong ? t('resetCountDialog.title') : undefined
                    }
                  >
                    <Eye className="w-3 h-3" />
                    {song.presentationCount}
                  </button>
                )}
              {song.keyLine && (
                <button
                  type="button"
                  onClick={handleOpenKeyLineDialog}
                  disabled={!canSetKey}
                  data-testid="song-key-button"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs transition-colors enabled:hover:bg-hover font-medium text-key shrink-0"
                  data-tooltip={canSetKey ? t('actions.setKeyLine') : undefined}
                >
                  <Music2 className="w-3 h-3" />
                  {song.keyLine}
                </button>
              )}
            </div>
          )
        }
        // The in-service actions, then the menu — see actionMenuItems.
        actions={
          <>
            {otherSongOnScreen && !isPhone && (
              <OpenOnScreenButton {...otherSongOnScreen} />
            )}
            {otherLastSong && lastSongInHeader && (
              <LastSongButton {...otherLastSong} />
            )}
            <HeaderBookmarkButton
              isBookmarked={isBookmarked}
              onToggle={handleToggleBookmark}
              label={isBookmarked ? t('bookmarks.remove') : t('bookmarks.add')}
              testId="song-bookmark-toggle"
            />
            {canAddToProgram && !isPhone && (
              <button
                type="button"
                onClick={() => setShowAddToScheduleModal(true)}
                aria-label={t('actions.addToSchedule')}
                data-testid="song-add-to-schedule"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-raised shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus text-fg-label hover:text-fg"
              >
                <CalendarPlus size={16} strokeWidth={1.5} />
              </button>
            )}
            {canSetKey && !isPhone && (
              <button
                type="button"
                onClick={handleOpenKeyLineDialog}
                aria-label={t('actions.setKeyLine')}
                data-testid="song-set-key-line"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-raised shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus text-fg-label hover:text-fg"
              >
                <Music size={16} strokeWidth={1.5} />
              </button>
            )}
            <ActionMenu
              items={actionMenuItems}
              label={t('actionsMenu.trigger')}
              testId="song-actions-menu"
            />
            <ProposeButton
              title={tProposals('proposeSong')}
              request={{
                target: { kind: 'song', songId: song.id, slideIndex: null },
                label: song.title,
              }}
            />
            {/* Last in the bar: opens the song editor on its slides. */}
            {canEditSong && (
              <button
                type="button"
                onClick={handleEdit}
                data-testid="song-edit"
                data-tooltip={t('actionsMenu.editDescription')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Pencil size={16} strokeWidth={1.5} className="shrink-0" />
                <span className={PHONE_BAR_LABEL}>{t('preview.edit')}</span>
              </button>
            )}
          </>
        }
      />

      <OtherVersionNotice
        kind="songs"
        id={song.id}
        versions={song.otherVersions}
        canChoose={canEditSong}
      />

      {isPhone ? (
        <div
          data-testid="song-phone-slides"
          className="flex-1 min-h-0 overflow-y-auto"
        >
          {slidesPanel.render()}
        </div>
      ) : (
        <Workspace
          id={isPowerpointLayout ? 'song-detail-powerpoint' : 'song-detail'}
          panels={workspacePanels}
          defaultLayout={
            isPowerpointLayout
              ? POWERPOINT_WORKSPACE_LAYOUT
              : CLASSIC_WORKSPACE_LAYOUT
          }
          defaultColumnSizes={
            isPowerpointLayout ? ['74%', '26%'] : ['30%', '40%', '30%']
          }
          previewPanelId="control"
          stacked={!isLargeScreen}
          stackedAsTabs
          className="flex-1 lg:min-h-0"
        />
      )}

      {/* The PowerPoint stage has its own previous / next. */}
      {/* A phone has no preview of its own: the bar shows the screen. */}
      {!isLargeScreen && !isPowerpointLayout && (
        <PhoneSlideControls
          testId="song-phone"
          onPrev={handlePrevSlide}
          onNext={handleNextSlide}
          canPrev={canNavigatePrev}
          canNext={canNavigateNext}
          isNavigating={navigateTemporary.isPending}
          onHide={handleHidePresentation}
          isHiding={clearTemporary.isPending}
          keepsTabBar
          movesLive={isOtherLive}
          project={
            previewMode &&
            stagedSlideIndex !== null &&
            stagedSlideIndex !== presentedSlideIndex
              ? {
                  onClick: handleProjectStaged,
                  isPending: presentTemporarySong.isPending,
                }
              : undefined
          }
        />
      )}

      <AddSongToScheduleModal
        isOpen={showAddToScheduleModal}
        songId={numericId}
        onClose={() => setShowAddToScheduleModal(false)}
        onAdded={handleSongAddedToSchedule}
      />

      <AddSongToScheduleModal
        isOpen={showAddBookmarksToScheduleModal}
        songIds={bookmarkSongIds}
        onClose={() => setShowAddBookmarksToScheduleModal(false)}
      />

      <ExportFormatModal
        isOpen={showExportFormatModal}
        onConfirm={handleExportFormatConfirm}
        onCancel={() => setShowExportFormatModal(false)}
      />

      {isPhone && (
        <PanelSheet
          isOpen={phonePanel === 'versions'}
          onClose={() => setPhonePanel(null)}
          testId="song-versions-sheet"
        >
          {renderVersionsPanel(() => setPhonePanel(null))}
        </PanelSheet>
      )}
      {isPhone && (
        <PanelSheet
          isOpen={phonePanel === 'music'}
          onClose={() => setPhonePanel(null)}
          testId="song-music-sheet"
        >
          {renderMusicPanel(() => setPhonePanel(null))}
        </PanelSheet>
      )}

      <SameThemeModal
        isOpen={showSameThemeModal}
        onClose={() => setShowSameThemeModal(false)}
        songId={song.id}
        songTitle={song.title}
      />

      {songHistory.dialog}
      {submitToLibrary.dialog}
      {shareLink.dialog}
      <KeyLineEditDialog ref={keyLineDialogRef} />
      <CategoryEditDialog ref={categoryDialogRef} />

      <ConfirmModal
        isOpen={showResetCountConfirm}
        title={t('resetCountDialog.title')}
        message={t('resetCountDialog.message')}
        confirmLabel={t('resetCountDialog.confirm')}
        onConfirm={handleResetPresentationCount}
        onCancel={() => setShowResetCountConfirm(false)}
      />
    </div>
  )
}
