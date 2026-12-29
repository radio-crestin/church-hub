import { useNavigate } from '@tanstack/react-router'
import {
  BookOpen,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FileText,
  LayoutTemplate,
  Loader2,
  Music,
  Paintbrush,
  Pencil,
  Play,
  Plus,
  Square,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { clearSectionLastVisited } from '~/features/navigation'
import {
  PhoneSlideControls,
  PhoneStage,
  useCanPresent,
  useClearTemporaryContent,
  usePresentationState,
} from '~/features/presentation'
import {
  ProgramProposalsPanel,
  useProgramProposalRole,
} from '~/features/program-proposals'
import {
  type ChurchProgramData,
  type ScheduleExportFormat,
  ScheduleExportFormatModal,
  useImportScheduleItems,
  useLoadScheduleFromFile,
  useSaveScheduleToFile,
} from '~/features/schedule-export'
import { useCopyAppLinkAction } from '~/features/shared-links'
import { PresentationThemeEditor } from '~/features/slide-templates/components/PresentationThemeEditor'
import { TemplatePicker } from '~/features/slide-templates/components/TemplatePicker'
import { TemplatePickerDialog } from '~/features/slide-templates/components/TemplatePickerDialog'
import { useAddDeckItem } from '~/features/slides-deck/hooks/useAddDeckItem'
import { useOpenDeckEditor } from '~/features/slides-deck/hooks/useOpenDeckEditor'
import { PptxDropChoiceDialog } from '~/features/slides-deck/pptx-import/components/PptxDropChoiceDialog'
import { PptxImportDialog } from '~/features/slides-deck/pptx-import/components/PptxImportDialog'
import { useImportPptxItem } from '~/features/slides-deck/pptx-import/hooks/useImportPptxItem'
import { usePptxDropChoice } from '~/features/slides-deck/pptx-import/hooks/usePptxDropChoice'
import { KeyLineEditDialog } from '~/features/song-key'
import { SongEditorModal, SongPickerModal } from '~/features/songs/components'
import { OtherVersionNotice } from '~/features/sync'
import type { WorkspaceLayout, WorkspacePanel } from '~/features/workspace'
import { useEditLayoutAction, Workspace } from '~/features/workspace'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { useIsPhone } from '~/hooks/useIsPhone'
import { usePermissions } from '~/provider/permissions-provider'
import { BackButton, Button, HeaderIconButton } from '~/ui/button'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { PageHeader } from '~/ui/page'
import { useToast } from '~/ui/toast'
import { AddProgramModal } from './AddProgramModal'
import { AddScheduleItemModal } from './AddScheduleItemModal'
import { BiblePassagePickerModal } from './BiblePassagePickerModal'
import { EditAsTextModal } from './EditAsTextModal'
import { InsertSlideModalWhenOpen } from './InsertSlideModalWhenOpen'
import { ProgramChangeProposer } from './ProgramChangeProposer'
import { ScenePickerModal } from './ScenePickerModal'
import { ScheduleAutomationSection } from './ScheduleAutomationSection'
import { ScheduleItemsPanel } from './ScheduleItemsPanel'
import { SchedulePreviewPanel } from './SchedulePreviewPanel'
import { ScheduleRunButton } from './ScheduleRunButton'
import {
  useAddItemToSchedule,
  useDeleteSchedule,
  useMarkScheduleItemSung,
  useReorderScheduleItems,
  useSchedule,
  useScheduleAutomation,
  useScheduleFlatNavigation,
  useScheduleKeyboardShortcuts,
  useScheduleKeyLineEditor,
  useScheduleRunToggle,
  useSetScheduleItemAdvance,
  useUpsertSchedule,
} from '../hooks'
import { useProgramChangeProposer } from '../hooks/useProgramChangeProposer'
import {
  useSetScheduleItemTemplate,
  useSetScheduleTemplate,
} from '../hooks/useSetScheduleTemplates'
import {
  MediaItemEditors,
  type MediaItemEditorsHandle,
} from '../media-items/MediaItemEditors'
import type { ScheduleItem, SlideTemplate } from '../types'
import { isAutomationOn } from '../utils/isAutomationOn'

/**
 * A program opens as the item list beside the live preview. Dragging the
 * preview onto the list's bottom edge stacks them instead — whichever suits
 * the operator's screen.
 */
const SCHEDULE_WORKSPACE_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-1', panelIds: ['items'] },
    { id: 'col-2', panelIds: ['preview'] },
    { id: 'col-3', panelIds: ['automation'] },
  ],
}

/** A step clicked by who may not present: it stays where it is. */
function ignoreStep() {}

interface SchedulePresenterProps {
  scheduleId: number
  onBack: () => void
  onDeleted?: () => void
  /** URL param for deep-linking to a specific item */
  urlItemIndex?: number
}

export function SchedulePresenter({
  scheduleId,
  onBack,
  onDeleted,
  urlItemIndex,
}: SchedulePresenterProps) {
  const { t } = useTranslation('schedules')
  const { t: tCommon } = useTranslation('common')
  const { t: tSidebar } = useTranslation('sidebar')
  const editLayoutAction = useEditLayoutAction('schedule-presenter')
  // Renaming rewrites the program, so it follows the same permission as the
  // program panel's editors.
  const { hasPermission } = usePermissions()
  const canEditProgram = hasPermission('programs.edit')
  const canDeleteProgram = hasPermission('programs.delete')
  const canSetKey = hasPermission('song_key.edit')
  // Worship team proposes changes instead (a lead or an admin approves).
  const { canPropose } = useProgramProposalRole()
  // Filling a program in is not editing its songs (Worship team does one,
  // not the other); a program loaded from a file may add songs.
  const canEditSongs = hasPermission('songs.edit')
  const canAddSongs = hasPermission('songs.create')
  // Who only follows the screens (Worship team) reads the steps: a click or
  // a key puts nothing up.
  const canPresent = useCanPresent()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const {
    data: schedule,
    isLoading,
    isError,
    refetch,
  } = useSchedule(scheduleId)
  const runToggle = useScheduleRunToggle(scheduleId)
  const copyAppLink = useCopyAppLinkAction('schedules', schedule?.uuid)

  // Handle schedule not found - redirect to list with toast
  useEffect(() => {
    if (!isLoading && (!schedule || isError)) {
      // Clear last visited to prevent navigation loop
      clearSectionLastVisited('schedules')
      showToast(t('messages.notFound'), 'error')
      onBack()
    }
  }, [isLoading, schedule, isError, showToast, t, onBack])

  // Handle back button - clear last visited so user stays on list
  const handleBack = useCallback(() => {
    clearSectionLastVisited('schedules')
    onBack()
  }, [onBack])
  const clearTemporary = useClearTemporaryContent()
  const { data: presentationState } = usePresentationState()
  const isLive =
    !(presentationState?.isHidden ?? true) &&
    !!presentationState?.temporaryContent
  const { saveSchedule, isPending: isSaving } = useSaveScheduleToFile()
  const { loadSchedule, isPending: isLoadingFile } = useLoadScheduleFromFile()
  const { importItems, isPending: isImporting } = useImportScheduleItems()
  const upsertSchedule = useUpsertSchedule()
  const deleteSchedule = useDeleteSchedule()
  const reorderItems = useReorderScheduleItems()
  const markSung = useMarkScheduleItemSung()
  const setItemAdvance = useSetScheduleItemAdvance()
  const addItemMutation = useAddItemToSchedule()

  // Layout state
  const [isLargeScreen, setIsLargeScreen] = useState(false)
  // A phone shows no preview: what is live sits small in the bottom bar.
  const isPhone = useIsPhone()

  // URL sync tracking - prevents loops when URL changes
  const lastUrlItemIndexRef = useRef<number | undefined>(undefined)
  const isInternalNavigationRef = useRef(false)
  // The ?itemIndex= the effect below last acted on.
  const handledUrlItemIndexRef = useRef<number | undefined>(undefined)

  // Title editing state
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [editedTitle, setEditedTitle] = useState('')
  const titleInputRef = useRef<HTMLInputElement>(null)

  // Modal states
  const [showExportFormatModal, setShowExportFormatModal] = useState(false)
  const [showImportConfirmModal, setShowImportConfirmModal] = useState(false)
  const [importData, setImportData] = useState<ChurchProgramData | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  // The automation section shows by itself while anything in it is on, for a
  // presentation with a countdown (which it starts, and whose slides it moves)
  // or one that runs, or once opened from the menu. Once up it stays, even
  // after its last setting is turned off, until the operator closes it.
  const [automationOpen, setAutomationOpen] = useState(false)
  // On a phone the template is chosen from the menu, so the name keeps its room.
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false)
  // Its own theme, open in the theme editor.
  const [themeEditorOpen, setThemeEditorOpen] = useState(false)
  const { data: runner } = useScheduleAutomation()
  const automationNeeded =
    (schedule ? isAutomationOn(schedule.automation) : false) ||
    (schedule?.items.some(
      (item) => item.itemType === 'countdown' && !item.skipped,
    ) ??
      false) ||
    (runner?.running === true && runner.scheduleId === scheduleId)
  useEffectOnChange(() => {
    if (automationNeeded) setAutomationOpen(true)
  }, [automationNeeded])
  const [showSlideModal, setShowSlideModal] = useState(false)
  const [slideTemplate, setSlideTemplate] =
    useState<SlideTemplate>('announcement')
  const [showEditAsText, setShowEditAsText] = useState(false)
  const [showBiblePassagePicker, setShowBiblePassagePicker] = useState(false)
  const [showScenePicker, setShowScenePicker] = useState(false)
  const [showProgramPicker, setShowProgramPicker] = useState(false)
  const [editingSongId, setEditingSongId] = useState<number | null>(null)
  const [editingSlideItem, setEditingSlideItem] = useState<ScheduleItem | null>(
    null,
  )
  const [editingBiblePassageItem, setEditingBiblePassageItem] =
    useState<ScheduleItem | null>(null)
  const [changingSongItem, setChangingSongItem] = useState<ScheduleItem | null>(
    null,
  )
  // State to control Add Menu visibility (for reopening after closing sub-modals)
  const [showAddMenu, setShowAddMenu] = useState(false)
  // Set while adding from the bar between two entries: the new item lands
  // right after this one instead of at the end.
  const [quickInsertAfterId, setQuickInsertAfterId] = useState<number | null>(
    null,
  )

  // Expand/collapse all triggers
  const [allExpanded, setAllExpanded] = useState(false)
  const [expandAllTrigger, setExpandAllTrigger] = useState(0)
  const [collapseAllTrigger, setCollapseAllTrigger] = useState(0)

  const deleteDialogRef = useRef<HTMLDialogElement>(null)
  const mediaEditorsRef = useRef<MediaItemEditorsHandle>(null)
  const addDeck = useAddDeckItem(scheduleId, refetch)
  const { pptx, importPptx, importPptxFile } = useImportPptxItem(
    scheduleId,
    refetch,
  )
  const pptxDrop = usePptxDropChoice(importPptxFile)
  const openDeckEditor = useOpenDeckEditor()
  const importDialogRef = useRef<HTMLDialogElement>(null)
  const { keyLineDialogRef, editKeyLine: handleEditKeyLine } =
    useScheduleKeyLineEditor()

  // Track screen size for responsive layout
  useEffect(() => {
    const checkScreenSize = () => {
      setIsLargeScreen(window.innerWidth >= 1024)
    }
    checkScreenSize()
    window.addEventListener('resize', checkScreenSize)
    return () => window.removeEventListener('resize', checkScreenSize)
  }, [])

  // Focus title input when editing starts
  useEffectOnChange(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus()
      titleInputRef.current.select()
    }
  }, [isEditingTitle])

  // Dialog handling
  useEffect(() => {
    if (showDeleteConfirm) {
      deleteDialogRef.current?.showModal()
    } else {
      deleteDialogRef.current?.close()
    }
  }, [showDeleteConfirm])

  useEffect(() => {
    if (showImportConfirmModal) {
      importDialogRef.current?.showModal()
    } else {
      importDialogRef.current?.close()
    }
  }, [showImportConfirmModal])

  // Get all schedule items
  const items = useMemo(() => schedule?.items ?? [], [schedule?.items])
  const proposer = useProgramChangeProposer(scheduleId, items)

  // URL sync — the program page deep-links a step through ?itemIndex=. The nav
  // hook hands us the step that is about to go live so the URL can follow it.
  const handleBeforeNavigate = useCallback(
    (flatIndex: number) => {
      isInternalNavigationRef.current = true
      lastUrlItemIndexRef.current = flatIndex
      navigate({
        to: '/schedules/$scheduleId',
        params: { scheduleId: String(scheduleId) },
        search: { itemIndex: flatIndex },
        replace: true,
      })
    },
    [navigate, scheduleId],
  )

  const {
    flatItems,
    currentFlatIndex,
    canNavigatePrev,
    canNavigateNext,
    presentSongSlide,
    presentPassageVerse,
    presentVerseteEntry,
    presentAnnouncement,
    presentScene,
    presentSingleStep,
    presentDeckStep,
    presentFlatIndex,
    goNext,
    goPrev,
    selectedItemId,
    selectItem,
  } = useScheduleFlatNavigation({
    scheduleId,
    items,
    onBeforeNavigate: handleBeforeNavigate,
  })

  // Someone arrived on (or navigated to) a ?itemIndex= URL — put that step up.
  // Only a new URL counts: the URL lags behind quick presses, and taking an
  // old one again whenever `presentFlatIndex` changed put a step back up.
  useEffect(() => {
    if (
      !canPresent ||
      flatItems.length === 0 ||
      urlItemIndex === handledUrlItemIndexRef.current
    )
      return
    handledUrlItemIndexRef.current = urlItemIndex
    if (
      urlItemIndex === lastUrlItemIndexRef.current ||
      isInternalNavigationRef.current
    ) {
      isInternalNavigationRef.current = false
      return
    }

    lastUrlItemIndexRef.current = urlItemIndex

    if (urlItemIndex !== undefined) void presentFlatIndex(urlItemIndex)
  }, [canPresent, urlItemIndex, flatItems.length, presentFlatIndex])

  // Title editing handlers
  const handleStartEditTitle = useCallback(() => {
    setEditedTitle(schedule?.title ?? '')
    setIsEditingTitle(true)
  }, [schedule?.title])

  const handleSaveTitle = useCallback(async () => {
    if (!editedTitle.trim()) {
      showToast(t('messages.titleRequired'), 'error')
      return
    }

    const result = await upsertSchedule.mutateAsync({
      id: scheduleId,
      title: editedTitle.trim(),
      description: schedule?.description ?? null,
    })

    if (result.success) {
      setIsEditingTitle(false)
      showToast(t('messages.saved'), 'success')
    } else {
      showToast(t('messages.error'), 'error')
    }
  }, [
    editedTitle,
    scheduleId,
    schedule?.description,
    upsertSchedule,
    showToast,
    t,
  ])

  const handleCancelEditTitle = useCallback(() => {
    setIsEditingTitle(false)
    setEditedTitle('')
  }, [])

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        handleSaveTitle()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        handleCancelEditTitle()
      }
    },
    [handleSaveTitle, handleCancelEditTitle],
  )

  // The items panel talks in (item, sub-index); the nav hook owns the rest —
  // the flat index, the next-item preview and the URL sync.
  const handleSlideClick = canPresent ? presentSongSlide : ignoreStep
  const handleVerseClick = canPresent ? presentPassageVerse : ignoreStep
  const handleEntryClick = canPresent ? presentVerseteEntry : ignoreStep
  const handleAnnouncementClick = canPresent ? presentAnnouncement : ignoreStep
  const handleSceneClick = canPresent ? presentScene : undefined
  const handlePrevSlide = goPrev
  const handleNextSlide = goNext

  // Keyboard shortcuts for schedule navigation
  // Uses global keyboard context with PAGE priority to take precedence over
  // the default presentation navigation (which only knows about current song)
  useScheduleKeyboardShortcuts({
    onNextSlide: handleNextSlide,
    onPrevSlide: handlePrevSlide,
    onHidePresentation: () => clearTemporary.mutate(),
    canNavigateNext,
    canNavigatePrev,
    enabled: canPresent,
  })

  // Edit handlers — called from AddScheduleItemModal, which closes itself
  // before handing off to a dedicated editor. Songs are picked inside that
  // modal now, so there is no separate "add song" handler here; the standalone
  // SongPickerModal is only used for *changing* an existing song.
  const handleAddSlide = useCallback((template: SlideTemplate) => {
    setSlideTemplate(template)
    setShowSlideModal(true)
  }, [])

  const handleAddBiblePassage = useCallback(() => {
    setShowBiblePassagePicker(true)
  }, [])

  const handleAddScene = useCallback(() => {
    setShowScenePicker(true)
  }, [])

  const handleSceneSelect = useCallback(
    (obsSceneName: string) => {
      addItemMutation.mutate(
        {
          scheduleId,
          input: {
            slideType: 'scene',
            obsSceneName,
            afterItemId: quickInsertAfterId ?? undefined,
          },
        },
        {
          onSuccess: () => {
            showToast(t('messages.itemAdded'), 'success')
            refetch()
          },
          onError: () => {
            showToast(t('messages.error'), 'error')
          },
        },
      )
    },
    [addItemMutation, scheduleId, showToast, t, refetch, quickInsertAfterId],
  )

  // Callback to reopen add menu after closing sub-modals (only for non-edit
  // mode). An insert from the bar between entries just ends instead.
  const handleReopenAddMenu = useCallback(() => {
    if (quickInsertAfterId !== null) {
      setQuickInsertAfterId(null)
      return
    }
    setShowAddMenu(true)
  }, [quickInsertAfterId])

  /** The bar between two entries: the add menu, inserting after `afterItemId`. */
  const handleQuickInsert = useCallback((afterItemId: number) => {
    setQuickInsertAfterId(afterItemId)
    setShowAddMenu(true)
  }, [])

  // Reorder handler
  const handleReorder = useCallback(
    async (oldIndex: number, newIndex: number) => {
      const newItems = [...items]
      const [removed] = newItems.splice(oldIndex, 1)
      newItems.splice(newIndex, 0, removed)

      await reorderItems.mutateAsync({
        scheduleId,
        input: { itemIds: newItems.map((item) => item.id) },
      })
    },
    [items, scheduleId, reorderItems],
  )

  /** Ticks a program item off — songs, readings, announcements, scenes alike. */
  const handleToggleSung = useCallback(
    (item: ScheduleItem) => {
      markSung.mutate({
        scheduleId,
        itemId: item.id,
        isSung: !item.isSung,
      })
    },
    [markSung, scheduleId],
  )

  // While autoplay is on, each item shows how long its slides stay up and
  // can be given its own time, like PowerPoint's "After" per slide.
  const autoplaySeconds = schedule?.automation.autoplaySeconds ?? null
  const autoplayByText = schedule?.automation.autoplayByText ?? true
  const setScheduleTemplate = useSetScheduleTemplate()
  const setItemTemplate = useSetScheduleItemTemplate()
  const itemAdvance = useMemo(
    () =>
      canEditProgram && autoplaySeconds != null
        ? {
            timing: { autoplaySeconds, autoplayByText },
            onChange: (item: ScheduleItem, advanceSeconds: number | null) =>
              setItemAdvance.mutate({
                scheduleId,
                itemId: item.id,
                advanceSeconds,
              }),
          }
        : undefined,
    [
      canEditProgram,
      autoplaySeconds,
      autoplayByText,
      setItemAdvance.mutate,
      scheduleId,
    ],
  )

  // Edit song handler (double-click)
  const handleEditSong = useCallback((songId: number) => {
    setEditingSongId(songId)
  }, [])

  // Delete item handler
  const handleDeleteItem = useCallback(
    async (item: ScheduleItem) => {
      const { removeItemFromSchedule } = await import('../service/schedules')
      const success = await removeItemFromSchedule(scheduleId, item.id)
      if (success) {
        showToast(t('messages.itemRemoved'), 'success')
        refetch()
      } else {
        showToast(t('messages.error'), 'error')
      }
    },
    [scheduleId, showToast, t, refetch],
  )

  // Edit item handler (for non-song items)
  const handleEditItem = useCallback(
    (item: ScheduleItem) => {
      if (mediaEditorsRef.current?.edit(item)) return
      if (item.itemType === 'slides') {
        openDeckEditor(item.scheduleId, item.id)
        return
      }
      if (item.itemType === 'song' && item.songId) {
        setEditingSongId(item.songId)
      } else if (item.itemType === 'bible_passage') {
        // Open bible passage picker for editing
        setEditingBiblePassageItem(item)
      } else if (item.itemType === 'slide') {
        // Open slide modal for editing (announcements and versete tineri)
        setEditingSlideItem(item)
      }
    },
    [openDeckEditor],
  )

  // Change song handler - replace song in schedule with another
  const handleChangeSong = useCallback((item: ScheduleItem) => {
    if (item.itemType === 'song') {
      setChangingSongItem(item)
    }
  }, [])

  // Navigate to song page handler (middle-click)
  const handleNavigateToSong = useCallback(
    (songId: number) => {
      navigate({
        to: '/songs/$songId',
        params: { songId: String(songId) },
      })
    },
    [navigate],
  )

  const handleSongSelected = useCallback(
    async (songId: number) => {
      if (changingSongItem) {
        // Replace the song in the schedule at the same position
        const {
          removeItemFromSchedule,
          addItemToSchedule,
          reorderScheduleItems,
        } = await import('../service/schedules')

        // Find the position of the item being replaced
        const currentIndex = items.findIndex(
          (item) => item.id === changingSongItem.id,
        )
        const isFirstItem = currentIndex === 0
        const previousItem = currentIndex > 0 ? items[currentIndex - 1] : null

        // Remove old song first
        const removeSuccess = await removeItemFromSchedule(
          scheduleId,
          changingSongItem.id,
        )
        if (removeSuccess) {
          // Add new song
          const result = await addItemToSchedule(scheduleId, {
            songId,
            // If not the first item, insert after the previous item
            afterItemId: isFirstItem ? undefined : previousItem?.id,
          })

          if (result.success && result.data) {
            // If it was the first item, we need to reorder to move it to the front
            if (isFirstItem) {
              // Build new order: new item first, then all other items in their current order
              const otherItems = items.filter(
                (item) => item.id !== changingSongItem.id,
              )
              const newOrder = [result.data.id, ...otherItems.map((i) => i.id)]
              await reorderScheduleItems(scheduleId, { itemIds: newOrder })
            }
            showToast(t('messages.songReplaced'), 'success')
            refetch()
          }
        }
        setChangingSongItem(null)
      } else {
        // Add song via API - the schedule will be refetched automatically
        const { addItemToSchedule } = await import('../service/schedules')
        const result = await addItemToSchedule(scheduleId, {
          songId,
          afterItemId: quickInsertAfterId ?? undefined,
        })
        setQuickInsertAfterId(null)
        if (result.success) {
          showToast(t('messages.itemAdded'), 'success')
          refetch()
        }
      }
    },
    [
      scheduleId,
      showToast,
      t,
      refetch,
      changingSongItem,
      items,
      quickInsertAfterId,
    ],
  )

  // Delete handler
  const handleDelete = useCallback(async () => {
    const success = await deleteSchedule.mutateAsync(scheduleId)
    if (success) {
      showToast(t('messages.deleted'), 'success')
      setShowDeleteConfirm(false)
      onDeleted?.()
      clearSectionLastVisited('schedules')
      navigate({ to: '/schedules' })
    } else {
      showToast(t('messages.error'), 'error')
    }
  }, [scheduleId, deleteSchedule, showToast, t, onDeleted, navigate])

  // Export handlers
  const handleOpenExportModal = useCallback(() => {
    setShowExportFormatModal(true)
  }, [])

  const handleExportFormatConfirm = useCallback(
    async (format: ScheduleExportFormat) => {
      setShowExportFormatModal(false)
      if (!schedule) return

      const result = await saveSchedule(schedule, format)
      if (result.success) {
        showToast(t('messages.savedToFile'), 'success')
      } else if (result.error) {
        showToast(result.error, 'error')
      }
    },
    [schedule, saveSchedule, showToast, t],
  )

  // Import handlers
  const handleLoadFromFile = useCallback(async () => {
    const result = await loadSchedule()
    if (result.cancelled) return

    if (!result.success || !result.data) {
      showToast(result.error ?? t('messages.error'), 'error')
      return
    }

    setImportData(result.data)
    setShowImportConfirmModal(true)
  }, [loadSchedule, showToast, t])

  const handleImportConfirm = useCallback(async () => {
    if (!importData) return

    const result = await importItems(scheduleId, importData)

    setShowImportConfirmModal(false)
    setImportData(null)

    if (result.success) {
      const messages: string[] = [
        t('messages.imported', { count: result.itemCount }),
      ]
      if (result.skippedSongs && result.skippedSongs.length > 0) {
        messages.push(
          t('messages.skippedSongs', { count: result.skippedSongs.length }),
        )
      }
      if (
        result.skippedBiblePassages &&
        result.skippedBiblePassages.length > 0
      ) {
        messages.push(
          t('messages.skippedBiblePassages', {
            count: result.skippedBiblePassages.length,
          }),
        )
      }
      showToast(messages.join('. '), 'success')
      refetch()
    } else {
      showToast(result.error ?? t('messages.error'), 'error')
    }
  }, [scheduleId, importData, importItems, showToast, t, refetch])

  // Divider drag handlers

  if (isLoading || !schedule) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2
          className="w-8 h-8 animate-spin text-fg-hint"
          strokeWidth={1}
        />
      </div>
    )
  }

  const showAutomationSection =
    canEditProgram && (automationOpen || automationNeeded)

  // The item list and the live preview are both movable: an operator who wants
  // the preview under the list rather than beside it just drags it there.
  const workspacePanels: WorkspacePanel[] = [
    {
      id: 'preview',
      title: t('panel.previewTitle'),
      // On a tablet the preview stays on top while the program scrolls, and
      // previous, hide and next move to the bottom bar; a phone has no
      // preview, only a small picture in that bar.
      pinned: true,
      available: !isPhone,
      render: () =>
        isLargeScreen ? (
          <SchedulePreviewPanel
            canNavigatePrev={canNavigatePrev}
            canNavigateNext={canNavigateNext || currentFlatIndex < 0}
            onPrevSlide={handlePrevSlide}
            onNextSlide={handleNextSlide}
          />
        ) : (
          <PhoneStage testId="schedule-phone-stage" />
        ),
    },
    {
      id: 'items',
      title: t('panel.itemsTitle'),
      render: () => (
        <div className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel">
          <div className="flex items-center justify-between border-b border-line p-3 pb-2 lg:p-4">
            <button
              type="button"
              onClick={() => {
                if (allExpanded) {
                  setCollapseAllTrigger((prev) => prev + 1)
                } else {
                  setExpandAllTrigger((prev) => prev + 1)
                }
                setAllExpanded((prev) => !prev)
              }}
              className="flex h-8 w-8 touch:h-11 touch:w-11 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg transition-colors"
              aria-label={
                allExpanded ? t('actions.collapseAll') : t('actions.expandAll')
              }
            >
              {allExpanded ? (
                <ChevronsDownUp size={16} strokeWidth={1.5} />
              ) : (
                <ChevronsUpDown size={16} strokeWidth={1.5} />
              )}
            </button>
            <div className="flex items-center gap-1.5">
              {isLargeScreen && <ScheduleRunButton scheduleId={scheduleId} />}
              {canEditProgram && (
                <button
                  type="button"
                  onClick={() => setShowEditAsText(true)}
                  aria-label={t('actions.editAsText')}
                  data-testid="schedule-edit-as-text"
                  className="flex h-8 touch:h-11 touch:min-w-11 justify-center items-center gap-2 rounded-lg bg-field px-2 text-sm font-medium text-fg transition-colors hover:bg-hover sm:px-3"
                >
                  <FileText size={16} strokeWidth={1.5} />
                  <span className="hidden sm:inline">
                    {t('actions.editAsText')}
                  </span>
                </button>
              )}
              {canEditProgram && (
                <AddScheduleItemModal
                  isOpen={showAddMenu}
                  onOpenChange={(open) => {
                    // The header's own "Adaugă" appends at the end.
                    if (open) setQuickInsertAfterId(null)
                    setShowAddMenu(open)
                  }}
                  onAddSong={handleSongSelected}
                  onAddBiblePassage={handleAddBiblePassage}
                  onAddSlide={handleAddSlide}
                  onAddScene={handleAddScene}
                  onAddMedia={(type) =>
                    mediaEditorsRef.current?.add(
                      type,
                      quickInsertAfterId ?? undefined,
                    )
                  }
                  onAddDeck={() => addDeck(quickInsertAfterId ?? undefined)}
                  onImportPptx={() =>
                    importPptx(quickInsertAfterId ?? undefined)
                  }
                  onAddProgram={() => setShowProgramPicker(true)}
                />
              )}
              {canPropose && (
                <ActionMenu
                  icon={Plus}
                  size="compact"
                  align="end"
                  label={t('proposals.propose.add')}
                  testId="schedule-propose-add"
                  items={[
                    {
                      id: 'propose-song',
                      label: t('proposals.propose.song'),
                      icon: <Music size={18} />,
                      onSelect: () => proposer.addSong(null),
                      testId: 'schedule-propose-song',
                    },
                    {
                      id: 'propose-passage',
                      label: t('proposals.propose.passage'),
                      icon: <BookOpen size={18} />,
                      onSelect: () => proposer.addPassage(null),
                      testId: 'schedule-propose-passage',
                    },
                  ]}
                />
              )}
              <PptxImportDialog pptx={pptx} />
              <PptxDropChoiceDialog choice={pptxDrop} />
            </div>
          </div>
          <div className="flex flex-1 flex-col overflow-hidden p-3 pt-2 lg:min-h-0 lg:p-4">
            <ProgramProposalsPanel scheduleId={scheduleId} />
            <div className="min-h-0 flex-1">
              <ScheduleItemsPanel
                scheduleId={scheduleId}
                items={items}
                isLoading={isLoading}
                onSlideClick={handleSlideClick}
                onVerseClick={handleVerseClick}
                onEntryClick={handleEntryClick}
                onAnnouncementClick={handleAnnouncementClick}
                onSceneClick={handleSceneClick}
                onSingleStepClick={canPresent ? presentSingleStep : undefined}
                onDeckStepClick={canPresent ? presentDeckStep : undefined}
                onReorder={
                  canEditProgram
                    ? handleReorder
                    : canPropose
                      ? proposer.move
                      : undefined
                }
                onEditSong={canEditSongs ? handleEditSong : undefined}
                onNavigateToSong={handleNavigateToSong}
                onDeleteItem={canPropose ? proposer.remove : handleDeleteItem}
                onEditItem={canPropose ? undefined : handleEditItem}
                onChangeSong={
                  canPropose ? proposer.changeSong : handleChangeSong
                }
                onEditKeyLine={
                  canSetKey
                    ? handleEditKeyLine
                    : canPropose
                      ? proposer.editKey
                      : undefined
                }
                proposing={canPropose}
                onToggleSung={canEditProgram ? handleToggleSung : undefined}
                // No dragging and no edit menu for who may not change it.
                readOnly={!canEditProgram && !canPropose}
                itemAdvance={itemAdvance}
                followOnPage={isPhone}
                onItemTemplateChange={
                  canEditProgram
                    ? (item, templateId) =>
                        setItemTemplate.mutate({
                          scheduleId,
                          itemId: item.id,
                          templateId,
                        })
                    : undefined
                }
                midiScheduleId={canEditProgram ? scheduleId : undefined}
                onQuickInsert={
                  canEditProgram
                    ? handleQuickInsert
                    : canPropose
                      ? (afterItemId) => proposer.addSong(afterItemId)
                      : undefined
                }
                selectedItemId={selectedItemId}
                onSelectItem={selectItem}
                expandAllTrigger={expandAllTrigger}
                collapseAllTrigger={collapseAllTrigger}
              />
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'automation',
      title: t('automation.title'),
      available: showAutomationSection,
      render: () => (
        <ScheduleAutomationSection
          key={schedule.id}
          schedule={schedule}
          items={items}
          onClose={() => setAutomationOpen(false)}
        />
      ),
    },
  ]

  // On a phone the header has room for the name and the menu only, so Run
  // and Delete move into the menu.
  const phoneRunAction: ActionMenuItem[] = runToggle.allowed
    ? [
        {
          id: 'run-schedule',
          label: runToggle.progress
            ? `${runToggle.label} (${runToggle.progress})`
            : runToggle.label,
          description: runToggle.description,
          icon: runToggle.isRunning ? <Square size={18} /> : <Play size={18} />,
          onSelect: runToggle.toggle,
          disabled: runToggle.isPending,
          active: runToggle.isRunning,
          testId: 'schedule-run-action',
        },
      ]
    : []
  const phoneDeleteAction: ActionMenuItem[] = canDeleteProgram
    ? [
        {
          id: 'delete-schedule',
          label: t('actions.delete'),
          icon: <Trash2 size={18} />,
          onSelect: () => setShowDeleteConfirm(true),
          testId: 'schedule-delete-action',
        },
      ]
    : []

  // Loading a file replaces the program's items.
  const loadFromFileAction: ActionMenuItem = {
    id: 'load-from-file',
    label: t('actions.loadFromFile'),
    description: t('actions.loadFromFileDescription'),
    icon:
      isLoadingFile || isImporting ? (
        <Loader2 size={18} className="animate-spin" />
      ) : (
        <Upload size={18} />
      ),
    onSelect: handleLoadFromFile,
    disabled: isLoadingFile || isImporting,
    testId: 'schedule-load-from-file-action',
  }

  // Panels only form movable columns on a large screen; renaming works anywhere.
  const menuItems: ActionMenuItem[] = [
    ...(isLargeScreen ? [] : phoneRunAction),
    ...(canEditProgram
      ? [
          {
            id: 'automation',
            label: t('automation.title'),
            description: t('automation.menuDescription'),
            icon: <Timer size={18} />,
            onSelect: () => setAutomationOpen(true),
            active: showAutomationSection,
            testId: 'schedule-automation-action',
          },
          {
            id: 'rename-schedule',
            label: t('actions.rename'),
            description: t('actions.renameDescription'),
            icon: <Pencil size={18} />,
            onSelect: handleStartEditTitle,
            testId: 'schedule-rename-action',
          },
          ...(isLargeScreen
            ? []
            : [
                {
                  id: 'template',
                  label: t('presentation:templates.presentation.menu'),
                  description: t(
                    'presentation:templates.presentation.menuDescription',
                  ),
                  icon: <LayoutTemplate size={18} />,
                  onSelect: () => setTemplateDialogOpen(true),
                  testId: 'schedule-template-action',
                },
              ]),
          ...(schedule?.templateId
            ? [
                {
                  id: 'edit-theme',
                  label: t('presentation:templates.presentation.edit'),
                  description: t(
                    'presentation:templates.presentation.editDescription',
                  ),
                  icon: <Paintbrush size={18} />,
                  onSelect: () => setThemeEditorOpen(true),
                  testId: 'schedule-edit-theme-action',
                },
              ]
            : []),
        ]
      : []),
    ...(copyAppLink ? [copyAppLink] : []),
    ...(canEditProgram && canAddSongs ? [loadFromFileAction] : []),
    {
      id: 'save-to-file',
      label: t('actions.saveToFile'),
      description: t('actions.saveToFileDescription'),
      icon: isSaving ? (
        <Loader2 size={18} className="animate-spin" />
      ) : (
        <Download size={18} />
      ),
      onSelect: handleOpenExportModal,
      disabled: isSaving,
      testId: 'schedule-save-to-file-action',
    },
    ...(isLargeScreen ? [editLayoutAction] : phoneDeleteAction),
  ]

  return (
    <div className="flex flex-col gap-4 h-full lg:overflow-hidden">
      <PageHeader
        back={
          <BackButton
            destination={tSidebar('navigation.schedules')}
            onClick={handleBack}
            testId="schedule-back"
          />
        }
        title={
          isEditingTitle ? (
            <div className="flex items-center gap-2 max-md:gap-0">
              <input
                ref={titleInputRef}
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                onKeyDown={handleTitleKeyDown}
                aria-label={t('modal.scheduleName')}
                data-testid="schedule-title-input"
                className="min-w-0 flex-1 px-2 py-1 text-lg font-semibold bg-field border border-transparent rounded-[10px] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus text-fg"
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                disabled={upsertSchedule.isPending}
                aria-label={t('actions.save')}
                data-testid="schedule-title-save"
                className="p-1.5 max-md:p-[13px] text-fg-label hover:bg-hover rounded-lg transition-colors"
              >
                {upsertSchedule.isPending ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Check size={18} />
                )}
              </button>
              <button
                type="button"
                onClick={handleCancelEditTitle}
                aria-label={t('actions.cancel')}
                className="p-1.5 max-md:p-[13px] text-fg-hint hover:bg-hover rounded-lg transition-colors"
              >
                <X size={18} />
              </button>
            </div>
          ) : canEditProgram && !isPhone ? (
            <button
              type="button"
              onClick={handleStartEditTitle}
              aria-label={t('actions.renameNamed', {
                title: schedule.title,
              })}
              data-tooltip={t('actions.rename')}
              data-testid="schedule-title-edit"
              className="flex h-10 max-w-full items-center gap-2 rounded-lg text-left hover:text-fg transition-colors"
            >
              <span className="truncate">{schedule.title}</span>
              <Pencil
                size={16}
                className="text-fg-hint shrink-0"
                strokeWidth={1.5}
              />
            </button>
          ) : (
            schedule.title
          )
        }
        meta={
          isPhone &&
          !isEditingTitle &&
          t('presenter.items', { count: schedule.items.length })
        }
        // While it is renamed on a phone, the name has the whole bar.
        actions={
          isPhone && isEditingTitle ? undefined : (
            <>
              {canEditProgram && isPhone && (
                <HeaderIconButton
                  label={t('actions.renameNamed', { title: schedule.title })}
                  onClick={handleStartEditTitle}
                  data-testid="schedule-title-edit"
                >
                  <Pencil strokeWidth={1.5} />
                </HeaderIconButton>
              )}
              {canEditProgram && isLargeScreen && (
                <TemplatePicker
                  variant="compact"
                  value={schedule.templateId}
                  noneLabel={t('presentation:templates.presentation.none')}
                  onChange={(templateId) =>
                    setScheduleTemplate.mutate({ scheduleId, templateId })
                  }
                  testId="schedule-template-picker"
                />
              )}
              {canEditProgram && isLargeScreen && schedule.templateId && (
                <button
                  type="button"
                  onClick={() => setThemeEditorOpen(true)}
                  data-tooltip={t(
                    'presentation:templates.presentation.editDescription',
                  )}
                  data-testid="schedule-edit-theme"
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover"
                >
                  <Paintbrush className="h-4 w-4" strokeWidth={1.5} />
                  {t('presentation:templates.presentation.edit')}
                </button>
              )}
              {canDeleteProgram && isLargeScreen && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg transition-colors"
                  aria-label={t('actions.delete')}
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
              <ActionMenu
                items={menuItems}
                label={tCommon('actionsMenu.trigger')}
                testId="schedule-presenter-actions-menu"
              />
            </>
          )
        }
      />

      <OtherVersionNotice
        kind="schedules"
        id={schedule.id}
        versions={schedule.otherVersions}
        canChoose={canEditProgram}
      />

      {/* Main Content - Two Panel Layout */}
      <Workspace
        id="schedule-presenter"
        panels={workspacePanels}
        defaultLayout={SCHEDULE_WORKSPACE_LAYOUT}
        defaultColumnSizes={
          showAutomationSection ? ['35%', '43%', '22%'] : ['40%', '60%']
        }
        previewPanelId="preview"
        stacked={!isLargeScreen}
        stackedAsTabs
        className="lg:flex-1 lg:min-h-0"
      />
      {themeEditorOpen && schedule.templateId && (
        <PresentationThemeEditor
          templateId={schedule.templateId}
          presentationTitle={schedule.title}
          onClose={() => setThemeEditorOpen(false)}
        />
      )}
      {canEditProgram && !isLargeScreen && (
        <TemplatePickerDialog
          open={templateDialogOpen}
          onClose={() => setTemplateDialogOpen(false)}
          value={schedule.templateId}
          noneLabel={t('presentation:templates.presentation.none')}
          onChange={(templateId) =>
            setScheduleTemplate.mutate({ scheduleId, templateId })
          }
          testId="schedule-template-picker"
        />
      )}
      {!isLargeScreen && (
        <PhoneSlideControls
          testId="schedule-phone"
          keepsTabBar
          // Something else on the screens: previous and next move it, as in
          // the control room.
          movesLive={isLive && currentFlatIndex < 0}
          onPrev={handlePrevSlide}
          onNext={handleNextSlide}
          canPrev={canNavigatePrev}
          canNext={canNavigateNext}
          isNavigating={false}
          onHide={() => clearTemporary.mutate()}
          isHiding={clearTemporary.isPending}
        />
      )}

      <MediaItemEditors
        ref={mediaEditorsRef}
        scheduleId={scheduleId}
        onChanged={refetch}
        onAddCancelled={handleReopenAddMenu}
      />

      {/* Song Picker Modal — only for replacing an existing song; adding a new
          one happens inside AddScheduleItemModal. */}
      {canPropose && <ProgramChangeProposer dialogs={proposer.dialogs} />}

      <SongPickerModal
        isOpen={!!changingSongItem}
        onClose={() => setChangingSongItem(null)}
        onSongSelect={handleSongSelected}
      />

      {/* Insert Slide Modal */}
      <InsertSlideModalWhenOpen
        isOpen={showSlideModal || !!editingSlideItem}
        onClose={() => {
          // Reopen add menu if we were adding (not editing) a slide
          if (showSlideModal && !editingSlideItem) {
            handleReopenAddMenu()
          }
          setShowSlideModal(false)
          setEditingSlideItem(null)
        }}
        scheduleId={scheduleId}
        afterItemId={quickInsertAfterId ?? undefined}
        initialTemplate={slideTemplate}
        editingItem={
          editingSlideItem
            ? {
                id: editingSlideItem.id,
                slideType: editingSlideItem.slideType,
                slideContent: editingSlideItem.slideContent,
                verseteTineriEntries:
                  editingSlideItem.allVerseteTineriEntries ??
                  editingSlideItem.verseteTineriEntries,
                itemConfig: editingSlideItem.itemConfig,
              }
            : undefined
        }
        onSaved={() => {
          // Done: the slide is in, so the add menu stays closed.
          setShowSlideModal(false)
          setEditingSlideItem(null)
          setQuickInsertAfterId(null)
          refetch()
        }}
      />

      {/* Edit as Text Modal */}
      <EditAsTextModal
        isOpen={showEditAsText}
        onClose={() => setShowEditAsText(false)}
        scheduleId={scheduleId}
        currentItems={items}
        onItemsUpdated={() => refetch()}
      />

      {/* Bible Passage Picker Modal */}
      <BiblePassagePickerModal
        isOpen={showBiblePassagePicker || !!editingBiblePassageItem}
        onClose={() => {
          // Reopen add menu if we were adding (not editing) a Bible passage
          if (showBiblePassagePicker && !editingBiblePassageItem) {
            handleReopenAddMenu()
          }
          setShowBiblePassagePicker(false)
          setEditingBiblePassageItem(null)
        }}
        scheduleId={scheduleId}
        editingItem={
          editingBiblePassageItem
            ? {
                id: editingBiblePassageItem.id,
                biblePassageReference:
                  editingBiblePassageItem.biblePassageReference,
              }
            : undefined
        }
        onSaved={() => refetch()}
      />

      {/* Scene Picker Modal */}
      <ScenePickerModal
        isOpen={showScenePicker}
        onClose={() => {
          handleReopenAddMenu()
          setShowScenePicker(false)
        }}
        onSceneSelect={(obsSceneName) => {
          handleSceneSelect(obsSceneName)
          setShowScenePicker(false)
          setQuickInsertAfterId(null)
        }}
      />

      {showProgramPicker && (
        <AddProgramModal
          scheduleId={scheduleId}
          afterItemId={quickInsertAfterId ?? undefined}
          onClose={(added) => {
            setShowProgramPicker(false)
            if (added) {
              setQuickInsertAfterId(null)
              refetch()
            } else {
              handleReopenAddMenu()
            }
          }}
        />
      )}

      {/* Export Format Modal */}
      <ScheduleExportFormatModal
        isOpen={showExportFormatModal}
        onConfirm={handleExportFormatConfirm}
        onCancel={() => setShowExportFormatModal(false)}
      />

      {/* Delete Confirmation Dialog */}
      <dialog
        ref={deleteDialogRef}
        onCancel={() => setShowDeleteConfirm(false)}
        onClick={(e) => {
          if (e.target === deleteDialogRef.current) setShowDeleteConfirm(false)
        }}
        className="fixed inset-0 m-auto w-full max-w-sm p-0 bg-panel rounded-xl border border-line shadow-popover backdrop:bg-black/50"
      >
        <div className="p-6">
          <h3 className="text-base font-semibold text-fg mb-2">
            {t('modal.deleteTitle')}
          </h3>
          <p className="text-sm text-fg-label mb-6">
            {t('modal.deleteMessage')}
          </p>
          <div className="flex justify-end gap-3">
            <Button
              onClick={() => setShowDeleteConfirm(false)}
              variant="secondary"
            >
              <X size={16} strokeWidth={1.5} />
              {tCommon('buttons.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={handleDelete}
              disabled={deleteSchedule.isPending}
            >
              {deleteSchedule.isPending ? (
                <Loader2 size={16} className="animate-spin" strokeWidth={1.5} />
              ) : (
                <Trash2 size={16} strokeWidth={1.5} />
              )}
              {t('actions.delete')}
            </Button>
          </div>
        </div>
      </dialog>

      {/* Import Confirmation Dialog */}
      <dialog
        ref={importDialogRef}
        onCancel={() => {
          setShowImportConfirmModal(false)
          setImportData(null)
        }}
        onClick={(e) => {
          if (e.target === importDialogRef.current) {
            setShowImportConfirmModal(false)
            setImportData(null)
          }
        }}
        className="fixed inset-0 m-auto w-full max-w-md p-0 bg-panel rounded-xl border border-line shadow-popover backdrop:bg-black/50"
      >
        <div className="p-6">
          <h3 className="text-base font-semibold text-fg mb-2">
            {t('import.title')}
          </h3>
          {importData && (
            <div className="space-y-4">
              <p className="text-sm text-fg-label">
                {t('import.message', { title: importData.schedule.title })}
              </p>
              <div className="p-3 bg-warning-tint border border-warning/40 rounded-lg">
                <p className="text-sm text-warning">{t('import.warning')}</p>
              </div>
              <div className="text-sm text-fg-label">
                <p>
                  {t('import.itemCount', { count: importData.items.length })}
                </p>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-3 mt-6">
            <Button
              onClick={() => {
                setShowImportConfirmModal(false)
                setImportData(null)
              }}
              variant="secondary"
            >
              <X size={16} strokeWidth={1.5} />
              {tCommon('buttons.cancel')}
            </Button>
            <Button onClick={handleImportConfirm} disabled={isImporting}>
              {isImporting ? (
                <Loader2 size={16} className="animate-spin" strokeWidth={1.5} />
              ) : (
                <Upload size={16} strokeWidth={1.5} />
              )}
              {t('import.confirm')}
            </Button>
          </div>
        </div>
      </dialog>

      {/* Song Editor Modal */}
      {editingSongId !== null && (
        <SongEditorModal
          isOpen={editingSongId !== null}
          songId={editingSongId}
          onClose={() => setEditingSongId(null)}
          onSaved={() => {
            refetch()
          }}
        />
      )}

      <KeyLineEditDialog ref={keyLineDialogRef} />
    </div>
  )
}
