import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isMobile } from '~/config'
import { InterruptedSlideInPreview } from '~/features/interrupted-slide/components/InterruptedSlideInPreview'
import { useLiveReturns } from '~/features/kept-pages/hooks/useLiveReturns'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { PreviewNotes } from './PreviewNotes'
import { TextMotionContext } from './rendering/TextMotionContext'
import { ScreenPreview } from './ScreenPreview'
import { TextStyleContextMenu } from './TextStyleContextMenu'
import { usePresentationState } from '../hooks'
import { usePreviewScreen } from '../hooks/usePreviewScreen'
import { useScreenContent } from '../hooks/useScreenContent'
import { useScreenSize } from '../hooks/useScreenSize'
import {
  useAddSlideHighlight,
  useRemoveSlideHighlight,
  useSetSlideHighlights,
  useSlideHighlights,
} from '../hooks/useSlideHighlights'
import { useTextSelection } from '../hooks/useTextSelection'
import type { TemporaryContent, TextStyleRange } from '../types'
import { withoutClock } from '../utils/withoutClock'

// Default highlight color
const DEFAULT_HIGHLIGHT_COLOR = '#FFFF00'

// Stable empty array to prevent unnecessary re-renders when no highlights exist
const EMPTY_STYLE_RANGES: TextStyleRange[] = []

// The frame spans the full width and at most the full height of the space it
// is given; the box inside is the largest one of the screen's proportions that
// fits the frame, centred. Where the parent has no fixed height (song, Bible and
// program panels) the frame simply follows the width.
//
// The box is taken out of flow on purpose. In flow, WebKit (the macOS desktop
// app) resolves its `h-full` against the frame's width-derived height before
// `max-h-full` caps it, so where the space is wider than the screen the box
// grows past the frame and its bottom is cut off — the last lines of the
// lyrics with it. Positioned against the frame, the height is the frame's
// final one in every engine. Centred with auto margins, not a transform, so
// the fixed-position context menu inside stays anchored to the viewport.
const FRAME_CLASS = 'relative mx-auto w-full max-h-full min-h-0'
const BOX_CLASS =
  'absolute inset-0 m-auto h-full max-w-full rounded-lg overflow-hidden bg-black'

interface LivePreviewProps {
  /**
   * Local preview override (Preview mode). When set, the stage shows this
   * staged content instead of the live projection, without affecting external
   * screens. Omitted everywhere except the song-detail control panel.
   */
  previewContent?: TemporaryContent | null
  /**
   * Plain black behind the text instead of the background (the song page's
   * "Background" toggle). Only this preview changes, never the screens.
   */
  hideBackground?: boolean
  /**
   * Leave the screen's clock out (the song page: the operator asked for the
   * words alone there). Only this preview changes, never the screens.
   */
  hideClock?: boolean
  /**
   * Play a video background, or show a still of it. The phone app shows a
   * still: a second video player on a phone costs battery and memory, and
   * the projector plays it anyway.
   */
  playVideo?: boolean
}

/**
 * The preview screen's picture as it is on the projector now, only smaller;
 * what it draws differently on purpose is noted on it (PreviewNotes).
 */
export function LivePreview(props: LivePreviewProps) {
  return <LivePicture key={useLiveReturns()} {...props} />
}

function LivePicture({
  previewContent = null,
  hideBackground = false,
  hideClock = false,
  playVideo = !isMobile(),
}: LivePreviewProps) {
  const { t } = useTranslation('presentation')

  const { data: presentationState } = usePresentationState()
  const {
    screen: ownScreen,
    previewScreen,
    isLoading: screenLoading,
    canView: canViewScreens,
  } = usePreviewScreen()
  // The operator's own preview types like the screen, unless they asked
  // their system for less motion.
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  // Highlight hooks
  const { data: slideHighlights } = useSlideHighlights()
  const addHighlight = useAddSlideHighlight()
  const removeHighlight = useRemoveSlideHighlight()
  const setHighlights = useSetSlideHighlights()

  // Ref for text selection tracking
  const previewContainerRef = useRef<HTMLDivElement>(null)
  const { getSelectedRange, hasSelection, clearSelection } =
    useTextSelection(previewContainerRef)

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{
    visible: boolean
    x: number
    y: number
    clickedHighlightId?: string
  }>({ visible: false, x: 0, y: 0 })

  // Use shared presentation content hook
  // `screen`: the preview screen with the template the content is drawn with
  const {
    screen,
    contentType,
    contentData,
    contentKey,
    morphLines,
    isVisible,
    leaving,
    nextSlideData,
    share,
    showsOwnChords,
    isDrawing,
  } = useScreenContent({
    screen: ownScreen,
    previewContent,
    ownChords: true,
  })

  // Handle context menu (right-click) on preview
  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      // Check if clicked on an existing styled element (mark, strong, u with data-highlight-id)
      const target = e.target as HTMLElement
      const styledElement = target.closest(
        '[data-highlight-id]',
      ) as HTMLElement | null
      const highlightId = styledElement?.dataset?.highlightId

      // Show context menu if text is selected OR clicking on existing styled text
      // hasSelection() reads from ref - doesn't trigger re-renders
      if (hasSelection() || highlightId) {
        e.preventDefault()
        setContextMenu({
          visible: true,
          x: e.clientX,
          y: e.clientY,
          clickedHighlightId: highlightId,
        })
      }
    },
    [hasSelection],
  )

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu({ visible: false, x: 0, y: 0 })
  }, [])

  const handleHighlight = useCallback(() => {
    const selectedRange = getSelectedRange()
    if (!selectedRange) return
    addHighlight.mutate({
      start: selectedRange.start,
      end: selectedRange.end,
      highlight: DEFAULT_HIGHLIGHT_COLOR,
    })
    clearSelection()
  }, [getSelectedRange, addHighlight, clearSelection])

  const handleBold = useCallback(() => {
    const selectedRange = getSelectedRange()
    if (!selectedRange) return
    addHighlight.mutate({
      start: selectedRange.start,
      end: selectedRange.end,
      bold: true,
    })
    clearSelection()
  }, [getSelectedRange, addHighlight, clearSelection])

  const handleRemoveStyle = useCallback(() => {
    if (contextMenu.clickedHighlightId) {
      removeHighlight.mutate(contextMenu.clickedHighlightId)
    }
  }, [contextMenu.clickedHighlightId, removeHighlight])

  // Get highlights from either query or presentation state
  // Memoized to prevent unnecessary reference changes that cause re-renders
  // which could clear text selections during DOM reconciliation
  const styleRanges = useMemo((): TextStyleRange[] => {
    return (
      slideHighlights ??
      presentationState?.slideHighlights ??
      EMPTY_STYLE_RANGES
    )
  }, [slideHighlights, presentationState?.slideHighlights])

  // The selected words, or the underlined ones clicked, which take the new
  // colour (none: the text's own).
  const handleUnderline = useCallback(
    (underlineColor?: string) => {
      const selectedRange = getSelectedRange()
      if (selectedRange) {
        addHighlight.mutate({
          start: selectedRange.start,
          end: selectedRange.end,
          underline: true,
          underlineColor,
        })
        clearSelection()
        return
      }
      const clicked = styleRanges.find(
        (range) => range.id === contextMenu.clickedHighlightId,
      )
      if (!clicked) return
      setHighlights.mutate(
        styleRanges.map((range) =>
          range === clicked
            ? { ...range, underline: true, underlineColor }
            : range,
        ),
      )
    },
    [
      getSelectedRange,
      addHighlight,
      clearSelection,
      styleRanges,
      contextMenu.clickedHighlightId,
      setHighlights,
    ],
  )

  // Keep the preview in the projected screen's own proportions (16:9 until the
  // screen's size is known), so elements land where they do on the screen.
  const screenSize = useScreenSize(screen ?? previewScreen)
  const aspectRatio = screenSize
    ? `${screenSize.width} / ${screenSize.height}`
    : '16 / 9'
  // Inside a size container (a PreviewStage's screen area, which already
  // leaves the controls their row), the frame is as large as the area allows
  // both ways. Outside one, cqh falls back to the viewport and the width stays
  // 100%.
  const ratio = screenSize ? screenSize.width / screenSize.height : 16 / 9
  const frameStyle = {
    aspectRatio,
    width: `min(100%, calc(100cqh * ${ratio}))`,
  }

  // Loading state: a wait of the app's own while the screen is on its way;
  // a user who may not see the screens is told so, never kept waiting.
  if (!screen) {
    return (
      <div className={FRAME_CLASS} style={frameStyle}>
        <div
          className={`${BOX_CLASS} flex items-center justify-center`}
          style={{ aspectRatio }}
          data-app-pending={screenLoading || undefined}
        >
          <div
            className="text-white/60 text-sm text-center px-4"
            data-testid="live-preview-message"
          >
            {screenLoading || canViewScreens
              ? t('screens.editor.loading')
              : t('livePreview.noScreenAccess')}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={FRAME_CLASS} style={frameStyle}>
      <div className={BOX_CLASS} style={{ aspectRatio }}>
        {/* The picker sits beside the mirrored content, not in it, so text
            selection offsets and content checks see only the screen. */}
        <div
          ref={previewContainerRef}
          data-testid="live-preview"
          data-app-pending={isDrawing || undefined}
          className="absolute inset-0"
          onContextMenu={handleContextMenu}
        >
          <TextMotionContext value={!reducedMotion}>
            <ScreenPreview
              screen={hideClock ? withoutClock(screen) : screen}
              screenSize={screenSize}
              contentType={contentType}
              contentData={contentData}
              contentKey={contentKey}
              morphLines={morphLines}
              isVisible={isVisible}
              leaving={leaving}
              nextSlideData={nextSlideData}
              share={share}
              styleRanges={styleRanges}
              hideBackground={hideBackground}
              playVideo={playVideo}
              crossfadeBackground
            />
          </TextMotionContext>
          {contextMenu.visible && (
            <TextStyleContextMenu
              position={{ x: contextMenu.x, y: contextMenu.y }}
              onClose={handleCloseContextMenu}
              onHighlight={handleHighlight}
              onBold={handleBold}
              onUnderline={handleUnderline}
              onRemoveStyle={handleRemoveStyle}
              showRemove={!!contextMenu.clickedHighlightId}
              highlightColor={DEFAULT_HIGHLIGHT_COLOR}
            />
          )}
        </div>
        <PreviewNotes
          backgroundHidden={hideBackground}
          ownChords={showsOwnChords}
        />
        {!previewContent && <InterruptedSlideInPreview />}
      </div>
    </div>
  )
}
