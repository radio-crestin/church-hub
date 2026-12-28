import { type DragEndEvent } from '@dnd-kit/core'
import { arrayMove } from '@dnd-kit/sortable'
import { Copy, GripVertical, Loader2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type {
  ScreenBackgroundConfig,
  TemporaryContent,
} from '~/features/presentation'
import { usePreviewScreen } from '~/features/presentation'
import { useDividerPosition } from '~/hooks/useDividerPosition'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { useContextMenu } from '~/ui/menu'
import { ConfirmModal } from '~/ui/modal'
import { smoothScrollTo } from '~/ui/scroll/smoothScrollTo'
import { isTypingTarget } from '~/utils/isTypingTarget'
import { SlideFilmstrip } from './SlideFilmstrip'
import { StageCanvas } from './StageCanvas'
import { useSlidePermissions } from '../../hooks/useSlidePermissions'
import { useSongSlideMenuItems } from '../../hooks/useSongSlideMenuItems'
import type { LocalSlide } from '../../types'
import { plainTextToSlideHtml } from '../../utils/plainTextToSlideHtml'

/** How many slides after the active one the filmstrip keeps in view. */
const FILMSTRIP_LOOKAHEAD = 2

interface SongStageEditorProps {
  slides: LocalSlide[]
  title: string
  keyLine: string | null
  songId: number | null
  /** The song's own background, drawn as the projection would. */
  background: ScreenBackgroundConfig | null
  /** Plain black instead of any background (the song page's toggle). */
  hideBackground?: boolean
  presentedSlideId?: number | null
  /** Position in `slides` of the slide on the projector, or null. */
  presentedSlidePosition?: number | null
  /** Bumped by the parent on each navigation (Present/Next/Prev, button or
   * keyboard). The canvas selection reacts to a change in this counter. */
  navSeq?: number
  /** Direction of the last navigation: +1 for Next, -1 for Prev, 0 when it only
   * moved the projector. Used to step the selection when nothing is being
   * projected. */
  navDir?: number
  /** Whether the last navigation drove the projector. When true it snaps the
   * selection to the projected slide (if this song is still on it); when false
   * it steps it by `navDir`. */
  navLive?: boolean
  /** Bumped by the parent when the projector moved to another slide of this
   * song without this page's navigation — the projection window, MIDI, the
   * program page, another device. The canvas follows it unless a slide is
   * being edited. */
  followSeq?: number
  /** Bumped by the parent when the song has finished on the projector: the
   * selection goes back to the first slide, unless a slide is being edited. */
  restartSeq?: number
  /** Project a slide to the screen by its index, without moving the editor. */
  onProjectSlide?: (index: number) => void
  /** Open a slide, by its index, in the slide editor dialog. */
  onEditSlide?: (index: number) => void
  /** Notifies the parent which slide is currently selected on the canvas, so it
   * can render per-slide UI (e.g. the speaker-notes panel) below the canvas. */
  onActiveSlideChange?: (index: number) => void
  /** Rendered directly under the stage (e.g. presentation nav buttons), hugging
   * its bottom edge. */
  /**
   * Formatting bar for the slide being edited. The canvas shows it only while
   * the in-place editor is mounted.
   */
  canvasToolbar?: React.ReactNode
  /**
   * Bumped when the slide's text is rewritten from the formatting bar rather
   * than typed, so the in-place editor takes the new text.
   */
  textVersion?: number
  canvasFooter?: React.ReactNode
  /** Rendered directly above the stage, as wide as the slide itself. */
  canvasHeader?: React.ReactNode
  /** Rendered at the very bottom of the canvas column, below the stage/nav
   * zone (e.g. the speaker-notes panel pinned to the column footer). */
  columnFooter?: React.ReactNode
  onSlidesChange: (slides: LocalSlide[]) => void
}

function reindex(slides: LocalSlide[]): LocalSlide[] {
  return slides.map((s, idx) => ({ ...s, sortOrder: idx }))
}

/**
 * PowerPoint-style song editor: a filmstrip of slide thumbnails plus a large
 * canvas that renders the current slide exactly as it will be projected and
 * lets the operator edit the lyrics directly on it (click the stage to edit;
 * changing slide leaves editing). It fills its parent's height on a large
 * screen, so the parent must be bounded.
 */
export function SongStageEditor({
  slides,
  title,
  keyLine,
  songId,
  background,
  hideBackground = false,
  presentedSlideId,
  presentedSlidePosition = null,
  navSeq = 0,
  navDir = 1,
  navLive = false,
  followSeq = 0,
  restartSeq = 0,
  onProjectSlide,
  onEditSlide,
  onActiveSlideChange,
  canvasToolbar,
  textVersion,
  canvasFooter,
  canvasHeader,
  columnFooter,
  onSlidesChange,
}: SongStageEditorProps) {
  const { t } = useTranslation('songs')
  const { screen, isLoading } = usePreviewScreen()

  // Resizable split between the filmstrip (column 1) and the canvas, persisted
  // per device. Only applied on large screens; on mobile the two stack.
  const containerRef = useRef<HTMLDivElement>(null)
  // Scroll viewport of the filmstrip column (column 1). Used to keep the active
  // thumbnail in view as navigation advances through the slides.
  const filmstripScrollRef = useRef<HTMLDivElement>(null)
  const isDragging = useRef(false)
  const [isLargeScreen, setIsLargeScreen] = useState(false)
  const [dividerPosition, setDividerPosition] = useDividerPosition(
    'song-stage:filmstrip',
    24,
  )

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const update = () => setIsLargeScreen(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  const handleDividerMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      isDragging.current = true
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      const handleMouseMove = (moveEvent: MouseEvent) => {
        if (!isDragging.current || !containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()
        const next = ((moveEvent.clientX - rect.left) / rect.width) * 100
        setDividerPosition(Math.min(50, Math.max(14, next)))
      }
      const handleMouseUp = () => {
        isDragging.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
    },
    [setDividerPosition],
  )

  // Track the active slide by id so the selection survives reordering/deletion.
  const [activeId, setActiveId] = useState<LocalSlide['id'] | null>(
    slides[0]?.id ?? null,
  )
  const [slideToDelete, setSlideToDelete] = useState<LocalSlide | null>(null)

  // Navigation (Next/Prev/Present, button or keyboard) moves the canvas: the
  // parent bumps `navSeq` and the selection reacts. While presenting we snap to
  // the live projected slide so the stage stays in sync with the output screen;
  // when nothing is live we step the selection by `navDir` so Next/Prev browse
  // the slides on the canvas. We key off `navSeq` (only bumped on navigation),
  // NOT the projected slide, so projecting a single slide via the green button
  // still leaves the edited slide untouched. Moves of the projector made
  // elsewhere are followed separately (`followSeq`, below).
  const navStateRef = useRef({
    slides,
    presentedSlidePosition,
    navLive,
    navDir,
  })
  navStateRef.current = { slides, presentedSlidePosition, navLive, navDir }
  // By position, not by id: an id the draft does not know would select
  // nothing, and the stage used to drop back to the first slide. With no live
  // slide to find, the selection stays where it is.
  const selectLiveSlide = useCallback(() => {
    const { slides: sl, presentedSlidePosition: livePosition } =
      navStateRef.current
    const liveSlide = livePosition === null ? undefined : sl[livePosition]
    if (liveSlide) setActiveId(liveSlide.id)
  }, [])
  useEffectOnChange(() => {
    if (navSeq === 0) return
    const { slides: sl, navLive: live, navDir: dir } = navStateRef.current
    if (live) {
      selectLiveSlide()
      return
    }
    setActiveId((prev) => {
      const idx = sl.findIndex((s) => s.id === prev)
      const base = idx < 0 ? 0 : idx
      const target = Math.min(Math.max(base + dir, 0), sl.length - 1)
      return sl[target]?.id ?? prev
    })
  }, [navSeq])

  // The projector moved on without this page — its window's arrows, MIDI, the
  // program page, another device — and the canvas goes with it, as it does
  // with the page's own Next/Prev. Except onto a slide being edited: moving the
  // canvas would close the editor under the operator's caret. Only the live
  // marker in the filmstrip moves then, and the canvas follows again from the
  // next move after editing ends — catching up the moment editing ends would
  // also fire when it ends by clicking another slide, flashing the live one
  // before the slide clicked.
  const isEditingRef = useRef(false)
  const handleEditingChange = useCallback((editing: boolean) => {
    isEditingRef.current = editing
  }, [])
  useEffectOnChange(() => {
    if (followSeq === 0 || isEditingRef.current) return
    selectLiveSlide()
  }, [followSeq, selectLiveSlide])

  // The song finished on the projector. If the stage was following it — on
  // the slide that was live last — it goes back to the first slide, ready to
  // present again, rather than holding the last one as if it were still
  // running. A slide the operator picked themselves stays, and so does one
  // being edited, for the same reason as above.
  const lastLivePositionRef = useRef<number | null>(null)
  if (presentedSlidePosition !== null) {
    lastLivePositionRef.current = presentedSlidePosition
  }
  useEffectOnChange(() => {
    if (restartSeq === 0 || isEditingRef.current) return
    const wasFollowing =
      lastActiveIndexRef.current === lastLivePositionRef.current
    lastLivePositionRef.current = null
    const first = navStateRef.current.slides[0]
    if (wasFollowing && first) setActiveId(first.id)
  }, [restartSeq])

  // The canvas always shows the SELECTED slide (the one "you're on"), in both
  // modes — projecting a different slide doesn't move it, and switching to Edit
  // keeps you on this slide. Projection is separate (green button / Present).
  const lastActiveIndexRef = useRef(0)
  const activeIndex = useMemo(() => {
    if (slides.length === 0) return -1
    const idx = slides.findIndex((s) => s.id === activeId)
    if (idx >= 0) return idx
    // The selected id went away without the operator picking another slide —
    // a save swapped a new slide's temporary id for its stored one. The slide
    // is still in the same place, so stay there rather than on the first one.
    return Math.min(lastActiveIndexRef.current, slides.length - 1)
  }, [slides, activeId])
  if (activeIndex >= 0) lastActiveIndexRef.current = activeIndex

  // Point the selection at that slide's current id, so later lookups by id
  // (Next/Prev stepping while nothing is live) still find it.
  useEffect(() => {
    const slide = slides[activeIndex]
    if (slide && slide.id !== activeId) setActiveId(slide.id)
  }, [slides, activeIndex, activeId])

  const effectiveIndex = activeIndex < 0 ? 0 : activeIndex
  const effectiveSongId = songId ?? 0

  // Surface the selected slide to the parent (for the notes panel below the
  // canvas), keyed on the effective index so it also fires on first mount.
  useEffect(() => {
    onActiveSlideChange?.(effectiveIndex)
  }, [effectiveIndex, onActiveSlideChange])

  // Keep the active thumbnail in view as navigation advances (e.g. a long song
  // in PowerPoint mode): scroll the filmstrip column only when the active slide
  // or the slides right after it are out of view, never the page. When it does
  // scroll, the active slide goes to the top, so the operator sees what is
  // coming next — a column that only ever showed the active slide at its
  // bottom edge told them nothing about the verse after it.
  useEffectOnChange(() => {
    const container = filmstripScrollRef.current
    if (!container || activeIndex < 0) return
    const active = container.querySelector<HTMLElement>(
      `[data-slide-index="${activeIndex}"]`,
    )
    if (!active) return
    const lastAhead = Math.min(
      activeIndex + FILMSTRIP_LOOKAHEAD,
      slides.length - 1,
    )
    const ahead =
      container.querySelector<HTMLElement>(
        `[data-slide-index="${lastAhead}"]`,
      ) ?? active
    const containerRect = container.getBoundingClientRect()
    const activeRect = active.getBoundingClientRect()
    const aheadRect = ahead.getBoundingClientRect()
    const margin = 8
    if (
      activeRect.top < containerRect.top + margin ||
      aheadRect.bottom > containerRect.bottom - margin
    ) {
      smoothScrollTo(
        container,
        container.scrollTop + (activeRect.top - containerRect.top - margin),
      )
    }
  }, [activeIndex, slides.length])

  // Presenting or navigating hands the keyboard to the active thumbnail.
  // Presenting opens the projection window, which takes the keyboard as it
  // appears; what the control window gets back has to land on something in
  // the page, or the next arrow key goes nowhere until the operator clicks a
  // slide. The thumbnail is a plain button, so the shortcut handlers see its
  // keys like any other.
  //
  // Keyed on the projected slide as well as on navigation: "Present" and the
  // green per-slide button change what is live before the local navigation
  // counter (if any) catches up, and the first projection of a session is
  // exactly when the projection window appears and takes the keyboard.
  // Never taken from a field the operator is typing in.
  useEffect(() => {
    if (navSeq === 0 && presentedSlideId == null) return
    if (isTypingTarget(document.activeElement)) return
    const thumbnail = filmstripScrollRef.current?.querySelector<HTMLElement>(
      `[data-slide-index="${activeIndex}"] [data-testid="stage-thumbnail"]`,
    )
    thumbnail?.focus({ preventScroll: true })
  }, [navSeq, activeIndex, presentedSlideId])

  const previewContent = useMemo<TemporaryContent>(
    () => ({
      type: 'song',
      data: {
        songId: effectiveSongId,
        title,
        keyLine,
        slides: slides.map((s) => ({
          id: typeof s.id === 'number' ? s.id : 0,
          content: s.content,
          chords: s.chords ?? null,
          sortOrder: s.sortOrder,
          styleOverrides: s.styleOverrides ?? null,
        })),
        currentSlideIndex: effectiveIndex,
        background,
      },
    }),
    [effectiveSongId, title, keyLine, slides, effectiveIndex, background],
  )

  // Clicking a slide only selects it (shows it on the canvas) — it never
  // projects. Projection happens via the per-slide green button or Present.
  const handleSelect = useCallback(
    (index: number) => setActiveId(slides[index]?.id ?? null),
    [slides],
  )

  const handleEditText = useCallback(
    (plainText: string) => {
      if (activeIndex < 0) return
      const id = slides[activeIndex].id
      const content = plainTextToSlideHtml(plainText)
      onSlidesChange(slides.map((s) => (s.id === id ? { ...s, content } : s)))
    },
    [activeIndex, slides, onSlidesChange],
  )

  // Bumped by each slide added, so the stage opens it with the caret in it.
  const [editRequest, setEditRequest] = useState(0)
  const handleAdd = useCallback(() => {
    const newSlide: LocalSlide = {
      id: `temp-${Date.now()}`,
      content: '',
      sortOrder: slides.length,
    }
    onSlidesChange([...slides, newSlide])
    setActiveId(newSlide.id)
    setEditRequest((count) => count + 1)
  }, [slides, onSlidesChange])

  const handleClone = useCallback(
    (slide: LocalSlide) => {
      const index = slides.findIndex((s) => s.id === slide.id)
      const clone: LocalSlide = {
        id: `temp-${Date.now()}`,
        content: slide.content,
        chords: slide.chords ? [...slide.chords] : null,
        sortOrder: index + 1,
        label: slide.label,
        styleOverrides: slide.styleOverrides ?? null,
      }
      onSlidesChange(
        reindex([
          ...slides.slice(0, index + 1),
          clone,
          ...slides.slice(index + 1),
        ]),
      )
      setActiveId(clone.id)
    },
    [slides, onSlidesChange],
  )

  const handleDeleteConfirm = useCallback(() => {
    if (!slideToDelete) return
    const index = slides.findIndex((s) => s.id === slideToDelete.id)
    const next = reindex(slides.filter((s) => s.id !== slideToDelete.id))
    onSlidesChange(next)
    // Select a sensible neighbour after deletion.
    const neighbour = next[Math.min(index, next.length - 1)]
    setActiveId(neighbour?.id ?? null)
    setSlideToDelete(null)
  }, [slideToDelete, slides, onSlidesChange])

  // A thumbnail's right-click menu: show it, edit it in the dialog, or the
  // copy and delete its own buttons offer.
  const slideMenu = useContextMenu('slide-context-menu')
  const slideMenuItems = useSongSlideMenuItems()
  // Showing a slide (its button, a double-click) is for those who run the
  // presentation; the server refuses anyone else.
  const { canPresent } = useSlidePermissions()
  const thumbnailMenuProps = (index: number) =>
    slideMenu.triggerProps(() => ({
      label: t('slideMenu.label', { number: index + 1 }),
      items: slideMenuItems({
        onPresent: onProjectSlide && (() => onProjectSlide(index)),
        onEdit: onEditSlide && (() => onEditSlide(index)),
        editItems: [
          {
            id: 'duplicate',
            label: t('stageEditor.cloneSlide'),
            icon: <Copy strokeWidth={1.5} />,
            onSelect: () => handleClone(slides[index]),
            separatorBefore: true,
            testId: 'slide-menu-duplicate',
          },
          {
            id: 'delete',
            label: t('stageEditor.deleteSlide'),
            icon: <Trash2 strokeWidth={1.5} />,
            onSelect: () => setSlideToDelete(slides[index]),
            testId: 'slide-menu-delete',
          },
        ],
      }),
    }))

  const handleReorder = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over || active.id === over.id) return
      const oldIndex = slides.findIndex((s) => s.id === active.id)
      const newIndex = slides.findIndex((s) => s.id === over.id)
      onSlidesChange(reindex(arrayMove(slides, oldIndex, newIndex)))
    },
    [slides, onSlidesChange],
  )

  if (isLoading || !screen) {
    return (
      <div className="flex items-center justify-center py-16 text-fg-hint">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="flex flex-col lg:flex-row gap-3 lg:gap-1 lg:h-full lg:min-h-0"
    >
      {/* Filmstrip (column 1, resizable) */}
      <div
        ref={filmstripScrollRef}
        data-testid="stage-filmstrip-scroll"
        className="order-2 lg:order-1 lg:overflow-y-auto lg:pr-1 lg:h-full lg:min-h-0"
        style={isLargeScreen ? { width: `${dividerPosition}%` } : undefined}
      >
        <SlideFilmstrip
          screen={screen}
          songId={effectiveSongId}
          title={title}
          keyLine={keyLine}
          background={background}
          hideBackground={hideBackground}
          slides={slides}
          activeIndex={activeIndex}
          presentedSlideId={presentedSlideId}
          onSelect={handleSelect}
          onReorder={handleReorder}
          onClone={handleClone}
          onDelete={setSlideToDelete}
          onAdd={handleAdd}
          onProject={canPresent ? onProjectSlide : undefined}
          menuTriggerProps={thumbnailMenuProps}
        />
      </div>

      {/* Draggable divider */}
      <div
        className="hidden lg:flex lg:order-2 items-center justify-center w-2 cursor-col-resize hover:bg-hover rounded transition-colors group shrink-0 lg:h-full"
        onMouseDown={handleDividerMouseDown}
      >
        <GripVertical
          size={16}
          className="text-fg-hint group-hover:text-fg-label transition-colors"
        />
      </div>

      {/* Canvas column. A size-container "stage zone" fills
          the space above the column footer: the stage fits (letterboxed) and is
          top-aligned with the nav hugging its bottom, so collapsing the notes
          leaves the stage put (it just grows) rather than re-centring. The
          notes panel is pinned to the column footer below the zone.

          Only a large screen gives the column a height to fill. Below lg the
          panels stack and the page scrolls, so a zone contained in both axes
          had nothing to take its height from and collapsed to 0, the nav and
          notes spilling over the thumbnails. There the zone contains only its
          width: its height is the stage's at that width, and with no container
          for the block axis `cqh` falls back to the viewport's height, so a
          phone held sideways still gets a stage that fits on screen. */}
      <div className="order-1 lg:order-3 lg:flex-1 lg:min-w-0 flex flex-col lg:min-h-0">
        <div className="flex flex-col items-center [container-type:inline-size] lg:min-h-0 lg:flex-1 lg:[container-type:size]">
          <StageCanvas
            header={canvasHeader}
            screen={screen}
            previewContent={previewContent}
            hideBackground={hideBackground}
            canEdit={activeIndex >= 0}
            editingToolbar={canvasToolbar}
            onEditText={handleEditText}
            textVersion={textVersion}
            onEditingChange={handleEditingChange}
            editRequest={editRequest}
            onAddSlide={slides.length === 0 ? handleAdd : undefined}
          />
          {canvasFooter}
        </div>
        {columnFooter}
      </div>

      {slideMenu.element}

      <ConfirmModal
        isOpen={!!slideToDelete}
        onCancel={() => setSlideToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={t('modal.deleteSlideTitle')}
        message={t('modal.deleteSlideMessage')}
        confirmLabel={t('actions.delete')}
        cancelLabel={t('common:buttons.cancel', 'Cancel')}
        variant="danger"
      />
    </div>
  )
}
