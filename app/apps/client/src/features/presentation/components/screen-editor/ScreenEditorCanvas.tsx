import { Lock } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { PreviewTexts, SelectedElement } from './hooks/useEditorState'
import { sampleChords } from './sampleChords'
import { sampleContent } from './sampleContent'
import type {
  BibleContentConfig,
  Constraints,
  ContentType,
  ScreenShareContentConfig,
  ScreenWithConfigs,
  SizeWithUnits,
  SongContentConfig,
} from '../../types'
import { formatReferenceWithWrapper } from '../../utils/formatReferenceWithWrapper'
import { formatSongTitle } from '../../utils/formatSongTitle'
import { ChordedText } from '../rendering/ChordedText'
import { ScreenBackground } from '../rendering/ScreenBackground'
import { TextContent } from '../rendering/TextContent'
import { arrangeSongBoxes } from '../rendering/utils/arrangeSongBoxes'
import { scaleTextStyle } from '../rendering/utils/scaleTextStyle'
import {
  calculatePixelBounds,
  clampBoundsToScreen,
  getBackgroundCSS,
  getTextStyleCSS,
} from '../rendering/utils/styleUtils'

interface ScreenEditorCanvasProps {
  screen: ScreenWithConfigs
  contentType: ContentType
  selectedElement: SelectedElement
  zoom: number
  previewTexts?: PreviewTexts
  onSelectElement: (element: SelectedElement) => void
  onUpdateElement: (
    elementType: string,
    updates: { constraints?: Constraints; size?: SizeWithUnits },
  ) => void
}

interface DraggableElementProps {
  /** Names it for tests: `screen-editor-canvas-<type>` */
  elementType: string
  x: number
  y: number
  width: number
  height: number
  constraints: Constraints
  size: SizeWithUnits
  isSelected: boolean
  isHidden?: boolean
  /** Pinned: it can be selected but not moved or resized */
  isLocked?: boolean
  onClick: () => void
  onConstraintChange: (constraints: Constraints) => void
  onSizeChange: (size: SizeWithUnits) => void
  canvasWidth: number
  screenWidth: number
  screenHeight: number
  canvasRef: React.RefObject<HTMLDivElement | null>
  children: React.ReactNode
}

type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'se' | 'sw' | 'ne' | 'nw' | null

function DraggableElement({
  elementType,
  x,
  y,
  width,
  height,
  constraints,
  size,
  isSelected,
  isHidden = false,
  isLocked = false,
  onClick,
  onConstraintChange,
  onSizeChange,
  canvasWidth,
  screenWidth,
  screenHeight,
  canvasRef,
  children,
}: DraggableElementProps) {
  const elementRef = useRef<HTMLDivElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [position, setPosition] = useState({ x, y })
  const positionRef = useRef(position)
  const [isResizing, setIsResizing] = useState<ResizeHandle>(null)
  const [currentSize, setCurrentSize] = useState({ width, height })
  const currentSizeRef = useRef(currentSize)
  const [resizeStart, setResizeStart] = useState({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    posX: 0,
    posY: 0,
  })

  const scale = canvasWidth / screenWidth

  useEffect(() => {
    setPosition({ x, y })
  }, [x, y])

  useEffect(() => {
    positionRef.current = position
  }, [position])

  useEffect(() => {
    setCurrentSize({ width, height })
  }, [width, height])

  useEffect(() => {
    currentSizeRef.current = currentSize
  }, [currentSize])

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      onClick()
      if (isLocked) return

      const canvasRect = canvasRef.current?.getBoundingClientRect()
      if (!canvasRect) return

      const mouseX = e.clientX - canvasRect.left
      const mouseY = e.clientY - canvasRect.top

      setIsDragging(true)
      setDragStart({ x: mouseX - position.x, y: mouseY - position.y })
    },
    [onClick, isLocked, position, canvasRef],
  )

  const handleResizeMouseDown = useCallback(
    (e: React.MouseEvent, handle: ResizeHandle) => {
      e.stopPropagation()
      e.preventDefault()
      setIsResizing(handle)
      setResizeStart({
        x: e.clientX,
        y: e.clientY,
        width: currentSize.width,
        height: currentSize.height,
        posX: position.x,
        posY: position.y,
      })
    },
    [currentSize, position],
  )

  // Convert pixel value to constraint value based on unit
  const toConstraintValue = useCallback(
    (pixelValue: number, unit: '%' | 'px', total: number) => {
      return unit === '%' ? (pixelValue / total) * 100 : pixelValue
    },
    [],
  )

  // Handle dragging - update enabled constraints
  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      const canvasRect = canvasRef.current?.getBoundingClientRect()
      if (!canvasRect) return

      const mouseX = e.clientX - canvasRect.left
      const mouseY = e.clientY - canvasRect.top

      const newX = mouseX - dragStart.x
      const newY = mouseY - dragStart.y
      setPosition({ x: newX, y: newY })
    }

    const handleMouseUp = () => {
      setIsDragging(false)
      // A click that moved nothing leaves the element's own place alone: it may
      // be drawn elsewhere, clear of the next-slide strip.
      if (positionRef.current.x === x && positionRef.current.y === y) return

      // Use refs to get latest values (avoids stale closure)
      const screenX = positionRef.current.x / scale
      const screenY = positionRef.current.y / scale
      const screenW = currentSizeRef.current.width / scale
      const screenH = currentSizeRef.current.height / scale

      // Update constraints based on which are enabled
      const newConstraints = { ...constraints }

      if (constraints.left.enabled) {
        newConstraints.left = {
          ...constraints.left,
          value: toConstraintValue(screenX, constraints.left.unit, screenWidth),
        }
      }
      if (constraints.right.enabled) {
        newConstraints.right = {
          ...constraints.right,
          value: toConstraintValue(
            screenWidth - screenX - screenW,
            constraints.right.unit,
            screenWidth,
          ),
        }
      }
      if (constraints.top.enabled) {
        newConstraints.top = {
          ...constraints.top,
          value: toConstraintValue(screenY, constraints.top.unit, screenHeight),
        }
      }
      if (constraints.bottom.enabled) {
        newConstraints.bottom = {
          ...constraints.bottom,
          value: toConstraintValue(
            screenHeight - screenY - screenH,
            constraints.bottom.unit,
            screenHeight,
          ),
        }
      }

      onConstraintChange(newConstraints)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [
    isDragging,
    dragStart,
    constraints,
    onConstraintChange,
    toConstraintValue,
    canvasRef,
    scale,
    screenWidth,
    screenHeight,
    x,
    y,
  ])

  // Handle resizing - update constraints and/or size based on handle and enabled constraints
  useEffect(() => {
    if (!isResizing) return

    const handleMouseMove = (e: MouseEvent) => {
      const deltaX = e.clientX - resizeStart.x
      const deltaY = e.clientY - resizeStart.y

      let newWidth = resizeStart.width
      let newHeight = resizeStart.height
      let newPosX = resizeStart.posX
      let newPosY = resizeStart.posY

      // Edge handles - single axis
      if (isResizing === 'n') {
        newHeight = Math.max(30, resizeStart.height - deltaY)
        newPosY = resizeStart.posY + deltaY
      } else if (isResizing === 's') {
        newHeight = Math.max(30, resizeStart.height + deltaY)
      } else if (isResizing === 'e') {
        newWidth = Math.max(50, resizeStart.width + deltaX)
      } else if (isResizing === 'w') {
        newWidth = Math.max(50, resizeStart.width - deltaX)
        newPosX = resizeStart.posX + deltaX
      }
      // Corner handles - both axes
      else if (isResizing === 'se') {
        newWidth = Math.max(50, resizeStart.width + deltaX)
        newHeight = Math.max(30, resizeStart.height + deltaY)
      } else if (isResizing === 'sw') {
        newWidth = Math.max(50, resizeStart.width - deltaX)
        newHeight = Math.max(30, resizeStart.height + deltaY)
        newPosX = resizeStart.posX + deltaX
      } else if (isResizing === 'ne') {
        newWidth = Math.max(50, resizeStart.width + deltaX)
        newHeight = Math.max(30, resizeStart.height - deltaY)
        newPosY = resizeStart.posY + deltaY
      } else if (isResizing === 'nw') {
        newWidth = Math.max(50, resizeStart.width - deltaX)
        newHeight = Math.max(30, resizeStart.height - deltaY)
        newPosX = resizeStart.posX + deltaX
        newPosY = resizeStart.posY + deltaY
      }

      setCurrentSize({ width: newWidth, height: newHeight })
      setPosition({ x: newPosX, y: newPosY })
    }

    const handleMouseUp = () => {
      setIsResizing(null)

      // Use refs to get latest values (avoids stale closure)
      const screenX = positionRef.current.x / scale
      const screenY = positionRef.current.y / scale
      const screenW = currentSizeRef.current.width / scale
      const screenH = currentSizeRef.current.height / scale

      const newConstraints = { ...constraints }
      const isHorizontalStretch =
        constraints.left.enabled && constraints.right.enabled
      const isVerticalStretch =
        constraints.top.enabled && constraints.bottom.enabled

      // Update constraints based on resize direction
      if (isResizing === 'w' || isResizing === 'nw' || isResizing === 'sw') {
        if (constraints.left.enabled) {
          newConstraints.left = {
            ...constraints.left,
            value: toConstraintValue(
              screenX,
              constraints.left.unit,
              screenWidth,
            ),
          }
        }
      }
      if (isResizing === 'e' || isResizing === 'ne' || isResizing === 'se') {
        if (constraints.right.enabled) {
          newConstraints.right = {
            ...constraints.right,
            value: toConstraintValue(
              screenWidth - screenX - screenW,
              constraints.right.unit,
              screenWidth,
            ),
          }
        }
      }
      if (isResizing === 'n' || isResizing === 'nw' || isResizing === 'ne') {
        if (constraints.top.enabled) {
          newConstraints.top = {
            ...constraints.top,
            value: toConstraintValue(
              screenY,
              constraints.top.unit,
              screenHeight,
            ),
          }
        }
      }
      if (isResizing === 's' || isResizing === 'sw' || isResizing === 'se') {
        if (constraints.bottom.enabled) {
          newConstraints.bottom = {
            ...constraints.bottom,
            value: toConstraintValue(
              screenHeight - screenY - screenH,
              constraints.bottom.unit,
              screenHeight,
            ),
          }
        }
      }

      onConstraintChange(newConstraints)

      // Update size if not in stretch mode for that axis
      const newSize = { ...size }
      if (!isHorizontalStretch) {
        newSize.width = toConstraintValue(screenW, size.widthUnit, screenWidth)
      }
      if (!isVerticalStretch) {
        newSize.height = toConstraintValue(
          screenH,
          size.heightUnit,
          screenHeight,
        )
      }
      onSizeChange(newSize)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [
    isResizing,
    resizeStart,
    constraints,
    size,
    onConstraintChange,
    onSizeChange,
    toConstraintValue,
    scale,
    screenWidth,
    screenHeight,
  ])

  // Determine border style based on selection and hidden state
  const getBorderStyle = () => {
    if (isSelected) return '2px solid var(--color-focus)'
    if (isHidden) return '2px dashed var(--color-fg-hint)'
    return '1px dashed rgba(255,255,255,0.3)'
  }

  return (
    <div
      ref={elementRef}
      data-testid={`screen-editor-canvas-${elementType}`}
      className={`absolute ${isLocked ? 'cursor-pointer' : 'cursor-move'} ${isDragging || isResizing ? 'z-50' : ''}`}
      style={{
        left: position.x,
        top: position.y,
        width: currentSize.width,
        height: currentSize.height,
        border: getBorderStyle(),
        boxSizing: 'border-box',
        opacity: isHidden ? 0.4 : 1,
      }}
      onMouseDown={handleMouseDown}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
      {isLocked && (
        <div
          className="absolute top-1 right-1 p-0.5 rounded bg-primary text-white pointer-events-none"
          data-testid="screen-editor-element-locked"
        >
          <Lock size={12} strokeWidth={2} />
        </div>
      )}
      {isSelected && !isLocked && (
        <>
          {/* Corner resize handles */}
          <div
            className="absolute -right-1 -bottom-1 w-3 h-3 bg-focus cursor-se-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 'se')}
          />
          <div
            className="absolute -left-1 -bottom-1 w-3 h-3 bg-focus cursor-sw-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 'sw')}
          />
          <div
            className="absolute -right-1 -top-1 w-3 h-3 bg-focus cursor-ne-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 'ne')}
          />
          <div
            className="absolute -left-1 -top-1 w-3 h-3 bg-focus cursor-nw-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 'nw')}
          />
          {/* Edge resize handles */}
          <div
            className="absolute left-1/2 -translate-x-1/2 -top-1 w-6 h-2 bg-focus cursor-n-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 'n')}
          />
          <div
            className="absolute left-1/2 -translate-x-1/2 -bottom-1 w-6 h-2 bg-focus cursor-s-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 's')}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 -left-1 w-2 h-6 bg-focus cursor-w-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 'w')}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 -right-1 w-2 h-6 bg-focus cursor-e-resize rounded-sm"
            onMouseDown={(e) => handleResizeMouseDown(e, 'e')}
          />
        </>
      )}
    </div>
  )
}

export function ScreenEditorCanvas({
  screen,
  contentType,
  selectedElement,
  zoom,
  previewTexts,
  onSelectElement,
  onUpdateElement,
}: ScreenEditorCanvasProps) {
  const { t } = useTranslation('presentation')
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [displaySize, setDisplaySize] = useState({ width: 800, height: 450 })

  const config = screen.contentConfigs[contentType]
  const defaultSample = useMemo(
    () => sampleContent(t)[contentType],
    [contentType, t],
  )
  const canvasWidth = screen.width
  const canvasHeight = screen.height

  // Merge custom preview texts with defaults
  const sample = useMemo(
    () => ({
      main: previewTexts?.main || defaultSample?.main,
      reference: previewTexts?.reference || defaultSample?.reference,
      person: previewTexts?.person || defaultSample?.person,
      // The song key is data-driven (not a user-editable preview text), so it
      // comes from the sample defaults only. Exposing it here lets the
      // first-slide preview render `sample.songKey` (see the songKey element).
      songKey: defaultSample?.songKey,
      songTitle: defaultSample?.songTitle,
      songTitleNumber: defaultSample?.songTitleNumber,
    }),
    [contentType, previewTexts, defaultSample],
  )

  // Calculate display size to fit container while maintaining aspect ratio
  useEffect(() => {
    const updateSize = () => {
      if (!containerRef.current) return
      const container = containerRef.current
      const maxWidth = container.clientWidth - 40
      const maxHeight = container.clientHeight - 40
      const aspectRatio = canvasWidth / canvasHeight

      let width = maxWidth
      let height = width / aspectRatio

      if (height > maxHeight) {
        height = maxHeight
        width = height * aspectRatio
      }

      setDisplaySize({ width: width * zoom, height: height * zoom })
    }

    updateSize()
    window.addEventListener('resize', updateSize)
    return () => window.removeEventListener('resize', updateSize)
  }, [canvasWidth, canvasHeight, zoom])

  const scale = displaySize.width / canvasWidth

  const handleBackgroundClick = () => {
    onSelectElement(null)
  }

  const handleConstraintChange = useCallback(
    (elementType: string) => (newConstraints: Constraints) => {
      onUpdateElement(elementType, { constraints: newConstraints })
    },
    [onUpdateElement],
  )

  const handleSizeChange = useCallback(
    (elementType: string) => (newSize: SizeWithUnits) => {
      onUpdateElement(elementType, { size: newSize })
    },
    [onUpdateElement],
  )

  // A song slide shows sample chords when the screen shows chords; the
  // template editor (screen 0) always does, as its chord size is always shown.
  const showsChords =
    contentType.startsWith('song') && (screen.showChords || screen.id <= 0)

  // Render elements based on content type
  const elements = useMemo(() => {
    const els: React.ReactElement[] = []

    // Guard: if config is undefined and not screen_share, return empty array
    // screen_share can work with default values even without config
    if (!config && contentType !== 'screen_share') {
      return els
    }

    // The song's title is set on the `song` layout alone, and every slide of
    // the song shows it.
    const titleConfig = contentType.startsWith('song')
      ? (screen.contentConfigs.song as SongContentConfig | undefined)?.songTitle
      : undefined
    // As on the screen: the title clears the next-slide strip, and the words
    // end where the strip or a title that shows begins.
    const songBoxes =
      contentType.startsWith('song') && config && 'mainText' in config
        ? arrangeSongBoxes(
            {
              words: config.mainText,
              title: titleConfig?.hidden ? undefined : titleConfig,
              strip: screen.nextSlideConfig,
            },
            { width: canvasWidth, height: canvasHeight },
          )
        : undefined
    const titleBounds =
      songBoxes?.title ??
      (titleConfig &&
        calculatePixelBounds(
          titleConfig.constraints,
          titleConfig.size,
          canvasWidth,
          canvasHeight,
        ))

    // Main text / Content text
    if (config && 'mainText' in config) {
      const mt = config.mainText
      const bounds = calculatePixelBounds(
        mt.constraints,
        mt.size,
        canvasWidth,
        canvasHeight,
      )

      const words = songBoxes?.words ?? bounds
      const wordsTop = (words.y - bounds.y) * scale

      els.push(
        <DraggableElement
          key="mainText"
          elementType="mainText"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={mt.constraints}
          size={mt.size}
          isSelected={selectedElement?.type === 'mainText'}
          isHidden={mt.hidden}
          isLocked={mt.locked}
          onClick={() => onSelectElement({ type: 'mainText' })}
          onConstraintChange={handleConstraintChange('mainText')}
          onSizeChange={handleSizeChange('mainText')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          {showsChords ? (
            <ChordedText
              content={sample.main ?? ''}
              chords={sampleChords(sample.main ?? '')}
              style={scaleTextStyle(mt.style, scale)}
              width={words.width * scale}
              height={words.height * scale}
              left={0}
              top={wordsTop}
              contentScale={1}
              chordScale={(config as SongContentConfig).chordScale}
              chordLook={(config as SongContentConfig).chordStyle}
            />
          ) : (
            <div className="absolute inset-x-0" style={{ top: wordsTop }}>
              <TextContent
                content={sample?.main ?? 'Main Content'}
                style={scaleTextStyle(mt.style, scale)}
                containerWidth={words.width * scale}
                containerHeight={words.height * scale}
                isHtml={true}
              />
            </div>
          )}
        </DraggableElement>,
      )
    }

    if (config && 'contentText' in config) {
      const ct = config.contentText
      const bounds = calculatePixelBounds(
        ct.constraints,
        ct.size,
        canvasWidth,
        canvasHeight,
      )

      // Check if reference should be prepended to content (Bible types only)
      const bibleConfig = config as BibleContentConfig
      const shouldPrependReference =
        bibleConfig.includeReferenceInContent && sample?.reference
      const formattedReference = sample?.reference
        ? formatReferenceWithWrapper(
            sample.reference,
            bibleConfig.referenceWrapperStyle,
          )
        : ''
      const displayContent = shouldPrependReference
        ? `${formattedReference} ${sample?.main ?? 'Content Text'}`
        : (sample?.main ?? 'Content Text')

      els.push(
        <DraggableElement
          key="contentText"
          elementType="contentText"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={ct.constraints}
          size={ct.size}
          isSelected={selectedElement?.type === 'contentText'}
          isHidden={ct.hidden}
          isLocked={ct.locked}
          onClick={() => onSelectElement({ type: 'contentText' })}
          onConstraintChange={handleConstraintChange('contentText')}
          onSizeChange={handleSizeChange('contentText')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          <TextContent
            content={displayContent}
            style={scaleTextStyle(ct.style, scale)}
            containerWidth={bounds.width * scale}
            containerHeight={bounds.height * scale}
          />
        </DraggableElement>,
      )
    }

    // Reference text (bible, versete_tineri)
    if (config && 'referenceText' in config) {
      const rt = config.referenceText
      const bounds = calculatePixelBounds(
        rt.constraints,
        rt.size,
        canvasWidth,
        canvasHeight,
      )

      // Check if reference is included in content (Bible types only)
      const bibleConfig = config as BibleContentConfig
      const isHiddenByInlineReference = bibleConfig.includeReferenceInContent

      els.push(
        <DraggableElement
          key="referenceText"
          elementType="referenceText"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={rt.constraints}
          size={rt.size}
          isSelected={selectedElement?.type === 'referenceText'}
          isHidden={rt.hidden || isHiddenByInlineReference}
          isLocked={rt.locked}
          onClick={() => onSelectElement({ type: 'referenceText' })}
          onConstraintChange={handleConstraintChange('referenceText')}
          onSizeChange={handleSizeChange('referenceText')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          <TextContent
            content={sample?.reference ?? 'Reference'}
            style={scaleTextStyle(rt.style, scale)}
            containerWidth={bounds.width * scale}
            containerHeight={bounds.height * scale}
          />
        </DraggableElement>,
      )
    }

    // Song key "gama" — only configurable in the "Cântec - Primul Slide" (first slide)
    // layout. The `song` config still carries a vestigial songKey for backward
    // compatibility, but it never renders at runtime, so hide it from the Song
    // tab to avoid the operator editing an element that has no effect.
    if (
      config &&
      'songKey' in config &&
      config.songKey &&
      contentType === 'song_first_slide'
    ) {
      const sk = config.songKey
      const bounds = calculatePixelBounds(
        sk.constraints,
        sk.size,
        canvasWidth,
        canvasHeight,
      )

      els.push(
        <DraggableElement
          key="songKey"
          elementType="songKey"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={sk.constraints}
          size={sk.size}
          isSelected={selectedElement?.type === 'songKey'}
          isHidden={sk.hidden}
          isLocked={sk.locked}
          onClick={() => onSelectElement({ type: 'songKey' })}
          onConstraintChange={handleConstraintChange('songKey')}
          onSizeChange={handleSizeChange('songKey')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          <TextContent
            content={sample?.songKey ?? 'G'}
            style={scaleTextStyle(sk.style, scale)}
            containerWidth={bounds.width * scale}
            containerHeight={bounds.height * scale}
          />
        </DraggableElement>,
      )
    }

    // Song title: moved and styled on the `song` slide; the first and last
    // slides draw it where that puts it.
    if (titleConfig && titleBounds) {
      const box = {
        x: titleBounds.x * scale,
        y: titleBounds.y * scale,
        width: titleBounds.width * scale,
        height: titleBounds.height * scale,
      }
      const title = (
        <TextContent
          content={formatSongTitle(
            sample?.songTitle,
            sample?.songTitleNumber,
            titleConfig.showNumber,
          )}
          style={scaleTextStyle(titleConfig.style, scale)}
          containerWidth={box.width}
          containerHeight={box.height}
        />
      )
      if (contentType === 'song') {
        els.push(
          <DraggableElement
            key="songTitle"
            elementType="songTitle"
            isLocked={titleConfig.locked}
            {...box}
            constraints={titleConfig.constraints}
            size={titleConfig.size}
            isSelected={selectedElement?.type === 'songTitle'}
            isHidden={titleConfig.hidden}
            onClick={() => onSelectElement({ type: 'songTitle' })}
            onConstraintChange={handleConstraintChange('songTitle')}
            onSizeChange={handleSizeChange('songTitle')}
            canvasWidth={displaySize.width}
            screenWidth={canvasWidth}
            screenHeight={canvasHeight}
            canvasRef={canvasRef}
          >
            {title}
          </DraggableElement>,
        )
      } else if (!titleConfig.hidden) {
        els.push(
          <div
            key="songTitle"
            data-testid="screen-editor-canvas-songTitle"
            className="absolute pointer-events-none"
            style={{
              left: box.x,
              top: box.y,
              width: box.width,
              height: box.height,
            }}
          >
            {title}
          </div>,
        )
      }
    }

    // Amin — only configurable in the "Cântec - Ultimul Slide" (last slide) layout. The
    // `song` config still carries a vestigial amen for backward compatibility,
    // but it never renders at runtime on a multi-slide song, so hide it from the
    // Song tab to avoid editing an element that has no effect.
    if (
      config &&
      'amen' in config &&
      config.amen &&
      contentType === 'song_last_slide'
    ) {
      const am = config.amen
      const bounds = calculatePixelBounds(
        am.constraints,
        am.size,
        canvasWidth,
        canvasHeight,
      )

      els.push(
        <DraggableElement
          key="amen"
          elementType="amen"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={am.constraints}
          size={am.size}
          isSelected={selectedElement?.type === 'amen'}
          isHidden={am.hidden}
          isLocked={am.locked}
          onClick={() => onSelectElement({ type: 'amen' })}
          onConstraintChange={handleConstraintChange('amen')}
          onSizeChange={handleSizeChange('amen')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          <TextContent
            content={am.text || 'Amin!'}
            style={scaleTextStyle(am.style, scale)}
            containerWidth={bounds.width * scale}
            containerHeight={bounds.height * scale}
          />
        </DraggableElement>,
      )
    }

    // Person label (versete_tineri)
    if (config && 'personLabel' in config) {
      const pl = config.personLabel
      const bounds = calculatePixelBounds(
        pl.constraints,
        pl.size,
        canvasWidth,
        canvasHeight,
      )

      els.push(
        <DraggableElement
          key="personLabel"
          elementType="personLabel"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={pl.constraints}
          size={pl.size}
          isSelected={selectedElement?.type === 'personLabel'}
          isHidden={pl.hidden}
          isLocked={pl.locked}
          onClick={() => onSelectElement({ type: 'personLabel' })}
          onConstraintChange={handleConstraintChange('personLabel')}
          onSizeChange={handleSizeChange('personLabel')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          <TextContent
            content={sample?.person ?? 'Person Name'}
            style={scaleTextStyle(pl.style, scale)}
            containerWidth={bounds.width * scale}
            containerHeight={bounds.height * scale}
          />
        </DraggableElement>,
      )
    }

    // Clock - per-content-type enable with shared global config for position/style
    const clockConfig = screen.globalSettings.clockConfig
    if (clockConfig && config?.clockEnabled) {
      // Default size for backwards compatibility with configs that don't have size
      const clockSize = clockConfig.size ?? {
        width: 10,
        widthUnit: '%' as const,
        height: 5,
        heightUnit: '%' as const,
      }
      // Calculate bounds and clamp to screen boundaries
      const rawBounds = calculatePixelBounds(
        clockConfig.constraints,
        clockSize,
        canvasWidth,
        canvasHeight,
      )
      const bounds = clampBoundsToScreen(rawBounds, canvasWidth, canvasHeight)

      els.push(
        <DraggableElement
          key="clock"
          elementType="clock"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={clockConfig.constraints}
          size={clockSize}
          isSelected={selectedElement?.type === 'clock'}
          isHidden={clockConfig.hidden}
          isLocked={clockConfig.locked}
          onClick={() => onSelectElement({ type: 'clock' })}
          onConstraintChange={handleConstraintChange('clock')}
          onSizeChange={handleSizeChange('clock')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          <TextContent
            content={clockConfig.showSeconds ? '12:34:56' : '12:34'}
            style={scaleTextStyle(clockConfig.style, scale)}
            containerWidth={bounds.width * scale}
            containerHeight={bounds.height * scale}
          />
        </DraggableElement>,
      )
    }

    // Next slide section (configurable per screen)
    if (screen.nextSlideConfig?.enabled) {
      const ns = screen.nextSlideConfig
      const bounds = calculatePixelBounds(
        ns.constraints,
        ns.size,
        canvasWidth,
        canvasHeight,
      )

      els.push(
        <DraggableElement
          key="nextSlide"
          elementType="nextSlide"
          x={bounds.x * scale}
          y={bounds.y * scale}
          width={bounds.width * scale}
          height={bounds.height * scale}
          constraints={ns.constraints}
          size={ns.size}
          isSelected={selectedElement?.type === 'nextSlide'}
          isHidden={ns.hidden}
          isLocked={ns.locked}
          onClick={() => onSelectElement({ type: 'nextSlide' })}
          onConstraintChange={handleConstraintChange('nextSlide')}
          onSizeChange={handleSizeChange('nextSlide')}
          canvasWidth={displaySize.width}
          screenWidth={canvasWidth}
          screenHeight={canvasHeight}
          canvasRef={canvasRef}
        >
          <div
            className="w-full h-full p-4"
            style={getBackgroundCSS(ns.background)}
          >
            <div
              style={{
                ...getTextStyleCSS(ns.labelStyle),
                fontSize: ns.labelStyle.maxFontSize * scale,
              }}
            >
              {ns.labelText}
            </div>
            <div
              className="mt-2"
              style={{
                ...getTextStyleCSS(ns.contentStyle),
                fontSize: ns.contentStyle.maxFontSize * scale,
              }}
            >
              {t('screens.editor.nextSlidePreview')}
            </div>
          </div>
        </DraggableElement>,
      )
    }

    // Screen share video preview (for screen_share content type)
    if (contentType === 'screen_share') {
      const screenShareConfig = config as ScreenShareContentConfig
      // Use videoElement from config or provide defaults
      const ve = screenShareConfig?.videoElement ?? {
        constraints: {
          left: { enabled: true, value: 0, unit: '%' as const },
          right: { enabled: true, value: 0, unit: '%' as const },
          top: { enabled: true, value: 0, unit: '%' as const },
          bottom: { enabled: true, value: 0, unit: '%' as const },
        },
        size: {
          width: 100,
          widthUnit: '%' as const,
          height: 100,
          heightUnit: '%' as const,
        },
        objectFit: 'contain' as const,
      }

      const bounds = calculatePixelBounds(
        ve.constraints,
        ve.size,
        canvasWidth,
        canvasHeight,
      )

      els.push(
        <div
          key="screenSharePreview"
          className="absolute bg-black/60 flex items-center justify-center overflow-hidden border border-dashed border-white/30"
          style={{
            left: bounds.x * scale,
            top: bounds.y * scale,
            width: bounds.width * scale,
            height: bounds.height * scale,
          }}
        >
          {/* Video placeholder with object-fit preview */}
          <div
            className="flex flex-col items-center justify-center gap-2"
            style={{
              width: '100%',
              height: '100%',
            }}
          >
            {/* Video icon */}
            <svg
              className="w-8 h-8 text-white/60"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
              />
            </svg>
            <span className="text-white/60 text-xs font-medium">
              {t('screens.editor.screenSharePreview')}
            </span>
            <span className="text-white/50 text-xs">{ve.objectFit}</span>
          </div>
        </div>,
      )
    }

    return els
  }, [
    screen,
    contentType,
    config,
    sample,
    selectedElement,
    onSelectElement,
    displaySize,
    scale,
    canvasWidth,
    canvasHeight,
    handleConstraintChange,
    handleSizeChange,
    showsChords,
  ])

  // Background style
  const bg =
    config && 'background' in config
      ? config.background
      : screen.globalSettings.defaultBackground

  return (
    <div
      ref={containerRef}
      className="flex-1 min-h-0 flex items-center justify-center bg-app overflow-auto p-4"
      onClick={handleBackgroundClick}
    >
      <div
        ref={canvasRef}
        data-testid="screen-editor-canvas"
        className="relative rounded-lg overflow-hidden border border-line"
        style={{
          width: displaySize.width,
          height: displaySize.height,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* First, so the (absolutely positioned) elements paint above it */}
        <ScreenBackground background={bg} />
        {elements}
      </div>
    </div>
  )
}
