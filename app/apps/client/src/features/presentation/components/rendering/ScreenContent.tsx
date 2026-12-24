import { Book, Megaphone, Music, User } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { DeckSlideRenderer } from '~/features/slides-deck/components/DeckSlideRenderer'
import { ChordDiagram } from '~/features/songs/components/ChordDiagram'
import { AnimatedText } from './AnimatedText'
import { ChordedText } from './ChordedText'
import { ClockText } from './ClockText'
import { EditableMainText } from './EditableMainText'
import { ScreenImage } from './ScreenImage'
import { ScreenShareQr } from './ScreenShareQr'
import { ScreenVideo } from './ScreenVideo'
import { TextContent } from './TextContent'
import type { ContentData, NextSlideData } from './types'
import { getClockOverrideLayout } from './utils/getClockOverrideLayout'
import { hasVisibleText } from './utils/hasVisibleText'
import { keepClearOfTitle } from './utils/keepClearOfTitle'
import { resolveSongElementConfig } from './utils/resolveSongElementConfig'
import { scaleTextStyle } from './utils/scaleTextStyle'
import {
  calculatePixelBounds,
  clampBoundsToScreen,
  getBackgroundCSS,
} from './utils/styleUtils'
import { withLyricsExit } from './utils/withLyricsExit'
import type {
  BibleContentConfig,
  ClockOverride,
  ContentType,
  ContentTypeConfig,
  ReferenceTextConfig,
  ScreenWithConfigs,
  SongContentConfig,
  TextStyleRange,
} from '../../types'
import {
  applySlideStyleOverride,
  resolveSlideFontScale,
} from '../../utils/applySlideStyleOverride'
import { formatReferenceWithWrapper } from '../../utils/formatReferenceWithWrapper'
import { formatSongTitle } from '../../utils/formatSongTitle'
import { NO_ANIMATION } from '../../utils/noAnimation'
import { offsetStyleRanges } from '../../utils/offsetStyleRanges'
import { toTextStyleRanges } from '../../utils/toTextStyleRanges'

/** Narrows a content config to the layouts that have the element `key`. */
function hasElement<K extends string>(
  config: ContentTypeConfig | undefined,
  key: K,
): config is Extract<ContentTypeConfig, Record<K, unknown>> {
  return !!config && key in config
}

export interface ScreenContentProps {
  screen: ScreenWithConfigs
  contentType: ContentType
  contentData: ContentData | null
  containerWidth: number
  containerHeight: number
  isVisible?: boolean
  nextSlideData?: NextSlideData
  styleRanges?: TextStyleRange[]
  /** Identity-based key that changes only on slide navigation, not content edits */
  contentKey?: string
  /**
   * The slide shares lines with the previous one (usePresentationContent):
   * the main text, the verse and the reference animate only what changed.
   */
  morphLines?: boolean
  /**
   * When true, the main lyrics element becomes editable in place (PowerPoint-style
   * slide editing). Only the stage editor sets this; projection is unaffected.
   */
  editableMainText?: boolean
  /** Placeholder shown on an empty editable slide */
  editPlaceholder?: string
  /** Called with the edited plain text (newline-separated lines) */
  onMainTextEdit?: (plainText: string) => void
  /** Bumped when the slide's text is rewritten from outside the editor. */
  textVersion?: number
  /**
   * Replaces the screen's clock with this one, shown on every content type
   * even where the screen hides its clock. Only the Control Room passes it;
   * projections always render the screen's own clock settings.
   */
  clockOverride?: ClockOverride
  /** A video item plays its sound here (a main display, not a preview). */
  videoSound?: boolean
  /**
   * Drawn on a box of other proportions than the screen's (a phone): the
   * slide's text may grow to fill its box there, not only to the screen's
   * scale (`Math.min` of the two), so it is as large as the box allows.
   */
  fitText?: boolean
}

export function ScreenContent({
  screen,
  contentType,
  contentData,
  containerWidth,
  containerHeight,
  isVisible = true,
  nextSlideData,
  styleRanges,
  contentKey: externalContentKey,
  morphLines = false,
  editableMainText = false,
  editPlaceholder,
  onMainTextEdit,
  textVersion,
  clockOverride,
  videoSound = false,
  fitText = false,
}: ScreenContentProps) {
  const [activeChord, setActiveChord] = useState<string | null>(null)

  const currentConfig = screen.contentConfigs[contentType]

  // Chords are shown per screen (its own switch, whatever template it draws
  // with); their size comes from the `song` layout, which the first and last
  // slide layouts share, so the operator sets it in one place.
  const songConfig =
    contentType === 'song' ||
    contentType === 'song_first_slide' ||
    contentType === 'song_last_slide'
      ? (screen.contentConfigs.song as SongContentConfig | undefined)
      : null
  const displayChordsEnabled = !!songConfig && screen.showChords

  // Cache the previous config when visible so we can use it for exit animations
  const cachedConfigRef = useRef<{
    config: ContentTypeConfig | undefined
    contentType: ContentType
  }>({ config: currentConfig, contentType })

  // Update cached config when visible and we have a non-empty content type
  if (isVisible && contentType !== 'empty' && currentConfig) {
    cachedConfigRef.current = { config: currentConfig, contentType }
  }

  // Use cached config when not visible (for exit animation), otherwise use current
  const config = isVisible ? currentConfig : cachedConfigRef.current.config

  // Generate a content key that changes when navigating to a different slide.
  // When an external identity-based key is provided (e.g. song|id|slideIndex),
  // use it so that editing the same slide's text doesn't trigger animations.
  const contentKey = useMemo(() => {
    if (externalContentKey) return externalContentKey
    if (!contentData) return 'empty'
    const parts: string[] = [contentType]
    if (contentData.mainText) {
      const text = contentData.mainText
      parts.push(`${text.slice(0, 30)}|${text.slice(-30)}|${text.length}`)
    }
    if (contentData.contentText) {
      const text = contentData.contentText
      parts.push(`${text.slice(0, 30)}|${text.slice(-30)}|${text.length}`)
    }
    if (contentData.referenceText) parts.push(contentData.referenceText)
    if (contentData.personLabel) parts.push(contentData.personLabel)
    return parts.join('|')
  }, [externalContentKey, contentType, contentData])

  // Screen dimensions
  const canvasWidth = screen.width
  const canvasHeight = screen.height

  // Calculate scales
  const scaleX = containerWidth / canvasWidth
  const scaleY = containerHeight / canvasHeight
  const fontScale = Math.min(scaleX, scaleY)
  // The slide's text (with its chords) fits its box; the clock keeps the
  // screen's scale.
  const textScale = fitText ? Math.max(scaleX, scaleY) : fontScale

  // Helper to scale bounds
  const scaleBounds = (bounds: {
    x: number
    y: number
    width: number
    height: number
  }) => ({
    x: bounds.x * scaleX,
    y: bounds.y * scaleY,
    width: bounds.width * scaleX,
    height: bounds.height * scaleY,
  })

  // The song's title, on every slide of the song (renderSongTitle)
  const titleConfig = songConfig?.songTitle
  const titleText = formatSongTitle(
    contentData?.songTitle,
    contentData?.songTitleNumber,
    titleConfig?.showNumber,
  )

  // Render main text
  const renderMainText = () => {
    if (!hasElement(config, 'mainText')) {
      return null
    }

    const mt = config.mainText
    if (mt.hidden) return null

    // The screen settings are the baseline; the slide states only where it
    // departs from them, so an untouched slide renders exactly as before and a
    // cleared override restores the screen defaults.
    const mainStyle = applySlideStyleOverride(
      mt.style,
      contentData?.styleOverrides,
    )
    const slideRanges = toTextStyleRanges(contentData?.styleOverrides)
    const mainRanges = [...(styleRanges ?? []), ...slideRanges]
    // Applied to the fitted size rather than to the fit ceiling — see
    // applySlideStyleOverride.
    const slideFontScale = resolveSlideFontScale(contentData?.styleOverrides)

    const bounds = keepClearOfTitle(
      calculatePixelBounds(mt.constraints, mt.size, canvasWidth, canvasHeight),
      titleConfig && !titleConfig.hidden && titleText
        ? calculatePixelBounds(
            titleConfig.constraints,
            titleConfig.size,
            canvasWidth,
            canvasHeight,
          )
        : undefined,
    )
    const scaledBounds = scaleBounds(bounds)
    const elementVisible = isVisible && !!contentData?.mainText

    // Stage editor: edit lyrics directly on the slide. Takes precedence over the
    // chord overlay (chords stay intact in the data, just not shown while editing)
    // so the operator always edits the raw text at the projected size/position.
    if (editableMainText && onMainTextEdit) {
      return (
        <EditableMainText
          key="mainText-edit"
          content={contentData?.mainText ?? ''}
          style={scaleTextStyle(mainStyle, textScale)}
          width={scaledBounds.width}
          height={scaledBounds.height}
          left={scaledBounds.x}
          top={scaledBounds.y}
          editKey={contentKey}
          textVersion={textVersion}
          placeholder={editPlaceholder}
          onEdit={onMainTextEdit}
          styleRanges={mainRanges}
          contentScale={slideFontScale}
        />
      )
    }

    // The lyrics with their chords over the words, when the screen shows them
    if (
      displayChordsEnabled &&
      contentData?.chords &&
      contentData.chords.length > 0 &&
      elementVisible
    ) {
      return (
        <ChordedText
          key="mainText-chords"
          content={contentData.mainText ?? ''}
          chords={contentData.chords}
          style={scaleTextStyle(mainStyle, textScale)}
          width={scaledBounds.width}
          height={scaledBounds.height}
          left={scaledBounds.x}
          top={scaledBounds.y}
          contentScale={slideFontScale}
          chordScale={songConfig?.chordScale}
          chordLook={songConfig?.chordStyle}
          onChordClick={setActiveChord}
        />
      )
    }

    return (
      <AnimatedText
        key="mainText"
        content={contentData?.mainText ?? ''}
        contentKey={`mainText-${contentKey}`}
        morphLines={morphLines}
        isVisible={elementVisible}
        style={scaleTextStyle(mainStyle, textScale)}
        width={scaledBounds.width}
        height={scaledBounds.height}
        left={scaledBounds.x}
        top={scaledBounds.y}
        isHtml={true}
        animationIn={'animationIn' in mt ? mt.animationIn : undefined}
        animationOut={'animationOut' in mt ? mt.animationOut : undefined}
        slideTransitionIn={
          'slideTransitionIn' in mt ? mt.slideTransitionIn : undefined
        }
        slideTransitionOut={
          'slideTransitionOut' in mt ? mt.slideTransitionOut : undefined
        }
        styleRanges={mainRanges}
        contentScale={slideFontScale}
        styleAnchorOffset={0}
      />
    )
  }

  // Render content text
  const renderContentText = () => {
    if (!hasElement(config, 'contentText')) return null

    const ct = config.contentText
    if (ct.hidden) return null

    const bounds = calculatePixelBounds(
      ct.constraints,
      ct.size,
      canvasWidth,
      canvasHeight,
    )
    const scaledBounds = scaleBounds(bounds)

    // Check if reference should be prepended to content
    const bibleConfig = config as BibleContentConfig
    const shouldPrependReference =
      bibleConfig.includeReferenceInContent && contentData?.referenceText
    const formattedReference = contentData?.referenceText
      ? formatReferenceWithWrapper(
          contentData.referenceText,
          bibleConfig.referenceWrapperStyle,
        )
      : ''
    // Live highlights count characters in the verse itself; this screen
    // shifts them past whatever it puts in front, so every screen marks the
    // same words whatever its own layout.
    const prefix = shouldPrependReference ? `${formattedReference} ` : ''
    const displayContent = `${prefix}${contentData?.contentText ?? ''}`

    const elementVisible = isVisible && !!contentData?.contentText

    return (
      <AnimatedText
        key="contentText"
        content={displayContent}
        contentKey={`contentText-${contentKey}`}
        morphLines={morphLines}
        isVisible={elementVisible}
        style={scaleTextStyle(ct.style, textScale)}
        width={scaledBounds.width}
        height={scaledBounds.height}
        left={scaledBounds.x}
        top={scaledBounds.y}
        isHtml={false}
        animationIn={'animationIn' in ct ? ct.animationIn : undefined}
        animationOut={'animationOut' in ct ? ct.animationOut : undefined}
        slideTransitionIn={
          'slideTransitionIn' in ct ? ct.slideTransitionIn : undefined
        }
        slideTransitionOut={
          'slideTransitionOut' in ct ? ct.slideTransitionOut : undefined
        }
        styleRanges={offsetStyleRanges(styleRanges, prefix.length)}
        styleAnchorOffset={prefix.length}
      />
    )
  }

  // Render reference text
  const renderReferenceText = () => {
    if (!hasElement(config, 'referenceText')) return null

    const rt = config.referenceText
    if (rt.hidden) return null

    // Skip rendering if reference is included in content
    const bibleConfig = config as BibleContentConfig
    if (bibleConfig.includeReferenceInContent) return null

    const bounds = calculatePixelBounds(
      rt.constraints,
      rt.size,
      canvasWidth,
      canvasHeight,
    )
    const scaledBounds = scaleBounds(bounds)
    const elementVisible = isVisible && !!contentData?.referenceText
    // Going on to the next verse ("Ioan 3:16" → "Ioan 3:17") the reference
    // only swaps its text: the verse changes with the slide's transition, the
    // reference at once. A slide that doesn't continue the one on screen
    // (another passage, background or template) transitions it as configured.
    const slideTransition = (
      key: 'slideTransitionIn' | 'slideTransitionOut',
    ) => (morphLines ? NO_ANIMATION : key in rt ? rt[key] : undefined)

    return (
      <AnimatedText
        key="referenceText"
        content={contentData?.referenceText ?? ''}
        contentKey={`referenceText-${contentKey}`}
        morphLines={morphLines}
        splitBy="reference"
        isVisible={elementVisible}
        style={scaleTextStyle(rt.style, textScale)}
        width={scaledBounds.width}
        height={scaledBounds.height}
        left={scaledBounds.x}
        top={scaledBounds.y}
        isHtml={false}
        animationIn={'animationIn' in rt ? rt.animationIn : undefined}
        animationOut={'animationOut' in rt ? rt.animationOut : undefined}
        slideTransitionIn={slideTransition('slideTransitionIn')}
        slideTransitionOut={slideTransition('slideTransitionOut')}
      />
    )
  }

  // Render a song element (gama, "Amin", title) from its layout.
  //
  // The element stays mounted on every slide and only its text comes and goes.
  // That way it takes the same slide-change path as the lyrics: the old key
  // fades out with the old verse and the new one fades in with the new verse.
  // Mounting it only when a key exists made it pop in at once and cut off the
  // moment the slide changed, out of step with the lyrics. It leaves with the
  // lyrics' exit too (withLyricsExit), so it goes when they go.
  const renderSongElement = (
    name: 'songKey' | 'amen' | 'songTitle',
    layoutElement: ReferenceTextConfig | undefined,
    elementContentKey: string,
    content = contentData?.[name] ?? '',
  ) => {
    const element = withLyricsExit(layoutElement, config)
    if (!element || element.hidden) return null

    const bounds = calculatePixelBounds(
      element.constraints,
      element.size,
      canvasWidth,
      canvasHeight,
    )
    const scaledBounds = scaleBounds(bounds)

    return (
      <AnimatedText
        key={name}
        content={content}
        contentKey={elementContentKey}
        isVisible={isVisible}
        style={scaleTextStyle(element.style, textScale)}
        width={scaledBounds.width}
        height={scaledBounds.height}
        left={scaledBounds.x}
        top={scaledBounds.y}
        isHtml={false}
        animationIn={element.animationIn}
        animationOut={element.animationOut}
        slideTransitionIn={element.slideTransitionIn}
        slideTransitionOut={element.slideTransitionOut}
      />
    )
  }

  // The song key ("gama"): contentData.songKey is only set on the first slide.
  const renderSongKey = () =>
    renderSongElement(
      'songKey',
      resolveSongElementConfig(config, songConfig, 'songKey'),
      `songKey-${contentKey}`,
    )

  // "Amin": contentData.amen is only set on the last slide.
  const renderAmen = () =>
    renderSongElement(
      'amen',
      resolveSongElementConfig(config, songConfig, 'amen'),
      `amen-${contentKey}`,
    )

  // The song's title, set on the `song` layout alone and shown on every slide
  // of the song. Keyed by the title, so it stays put from verse to verse and
  // only changes with the song.
  const renderSongTitle = () =>
    renderSongElement(
      'songTitle',
      titleConfig,
      `songTitle-${titleText}`,
      titleText,
    )

  // Render person label
  const renderPersonLabel = () => {
    if (!hasElement(config, 'personLabel')) return null

    const pl = config.personLabel
    if (pl.hidden) return null

    const bounds = calculatePixelBounds(
      pl.constraints,
      pl.size,
      canvasWidth,
      canvasHeight,
    )
    const scaledBounds = scaleBounds(bounds)
    const elementVisible = isVisible && !!contentData?.personLabel

    return (
      <AnimatedText
        key="personLabel"
        content={contentData?.personLabel ?? ''}
        contentKey={`personLabel-${contentKey}`}
        isVisible={elementVisible}
        style={scaleTextStyle(pl.style, textScale)}
        width={scaledBounds.width}
        height={scaledBounds.height}
        left={scaledBounds.x}
        top={scaledBounds.y}
        isHtml={false}
        animationIn={'animationIn' in pl ? pl.animationIn : undefined}
        animationOut={'animationOut' in pl ? pl.animationOut : undefined}
        slideTransitionIn={
          'slideTransitionIn' in pl ? pl.slideTransitionIn : undefined
        }
        slideTransitionOut={
          'slideTransitionOut' in pl ? pl.slideTransitionOut : undefined
        }
      />
    )
  }

  // Render clock with its own timer state for reliable updates
  const renderClock = () => {
    const clockConfig = screen.globalSettings.clockConfig
    if (!clockConfig) return null
    if (clockConfig.hidden) return null

    if (!currentConfig?.clockEnabled) return null

    const clockSize = clockConfig.size ?? {
      width: 10,
      widthUnit: '%' as const,
      height: 5,
      heightUnit: '%' as const,
    }

    const rawBounds = calculatePixelBounds(
      clockConfig.constraints,
      clockSize,
      canvasWidth,
      canvasHeight,
    )
    const bounds = clampBoundsToScreen(rawBounds, canvasWidth, canvasHeight)

    const scaledWidth = bounds.width * fontScale
    const scaledHeight = bounds.height * fontScale

    const constraints = clockConfig.constraints
    let scaledX: number
    let scaledY: number

    if (constraints.right.enabled && !constraints.left.enabled) {
      const rightPx =
        constraints.right.unit === '%'
          ? (constraints.right.value / 100) * containerWidth
          : constraints.right.value * scaleX
      scaledX = containerWidth - rightPx - scaledWidth
    } else {
      scaledX = bounds.x * scaleX
    }

    if (constraints.bottom.enabled && !constraints.top.enabled) {
      const bottomPx =
        constraints.bottom.unit === '%'
          ? (constraints.bottom.value / 100) * containerHeight
          : constraints.bottom.value * scaleY
      scaledY = containerHeight - bottomPx - scaledHeight
    } else {
      scaledY = bounds.y * scaleY
    }

    return (
      <ClockText
        key="clock"
        showSeconds={clockConfig.showSeconds}
        style={scaleTextStyle(clockConfig.style, fontScale)}
        width={scaledWidth}
        height={scaledHeight}
        left={scaledX}
        top={scaledY}
      />
    )
  }

  // One clock instead of the screen's, so a preview never shows two of them.
  const renderClockOverride = () => {
    if (!clockOverride) return null

    const { style, showSeconds, bounds, opacity } = getClockOverrideLayout(
      clockOverride,
      screen.globalSettings.clockConfig,
      canvasWidth,
      canvasHeight,
      hasVisibleText(config, contentData, isVisible),
    )
    const scaledBounds = scaleBounds(bounds)

    // The wrapper only fades the clock; its box stays positioned against the
    // screen, and the fade keeps pace with the text fading in and out over it.
    return (
      <div
        key="clockOverride"
        style={{ opacity, transition: 'opacity 300ms ease-out' }}
      >
        <ClockText
          showSeconds={showSeconds}
          style={scaleTextStyle(style, fontScale)}
          width={scaledBounds.width}
          height={scaledBounds.height}
          left={scaledBounds.x}
          top={scaledBounds.y}
        />
      </div>
    )
  }

  // Render next slide section (not animated)
  const renderNextSlideSection = () => {
    if (!screen.nextSlideConfig?.enabled) return null
    const ns = screen.nextSlideConfig
    if (ns.hidden) return null
    // Hide section when there's no next slide data
    if (!nextSlideData) return null
    // Guard against missing style configs from older database entries
    if (!ns.labelStyle || !ns.contentStyle) return null

    const bounds = calculatePixelBounds(
      ns.constraints,
      ns.size,
      canvasWidth,
      canvasHeight,
    )
    const scaledBounds = scaleBounds(bounds)
    const padding = 16 * fontScale
    const gap = 8 * fontScale

    const labelHeight = Math.min(
      scaledBounds.height * 0.3,
      ns.labelStyle.maxFontSize * fontScale * 1.5,
    )
    const contentHeight = scaledBounds.height - padding * 2 - labelHeight - gap

    // Build the label text: "Urmează:" + type-specific label + title
    const getLabelText = () => {
      if (!nextSlideData?.label) return ns.labelText
      // Include title for items that have one (e.g., songs)
      if (nextSlideData.title) {
        return `${ns.labelText} ${nextSlideData.label} - ${nextSlideData.title}`
      }
      // No title - just show the label without trailing colon
      return `${ns.labelText} ${nextSlideData.label}`
    }

    const getContentText = () => {
      if (nextSlideData?.verseteTineriSummary) {
        const { entries, hasMore } = nextSlideData.verseteTineriSummary
        // Show person names with reference in parentheses; a reading
        // nobody is named for shows its reference alone.
        const text = entries
          .map((entry) =>
            entry.personName
              ? `${entry.personName} (${entry.reference})`
              : entry.reference,
          )
          .join(', ')
        return hasMore ? `${text}, ...` : text
      }
      return nextSlideData?.preview || ''
    }

    // Determine if content should be compressed (for songs and announcements)
    const shouldCompress =
      nextSlideData?.contentType === 'song' ||
      nextSlideData?.contentType === 'announcement'

    // Get icon with background for content type
    const getContentTypeIcon = () => {
      const containerSize = labelHeight * 1.2
      const iconSize = containerSize * 0.5

      const iconConfigs: Record<
        string,
        { icon: React.ReactNode; bgColor: string; iconColor: string }
      > = {
        song: {
          icon: <Music size={iconSize} />,
          bgColor: 'rgba(99, 102, 241, 0.2)', // indigo
          iconColor: 'rgb(99, 102, 241)',
        },
        announcement: {
          icon: <Megaphone size={iconSize} />,
          bgColor: 'rgba(249, 115, 22, 0.2)', // orange
          iconColor: 'rgb(249, 115, 22)',
        },
        versete_tineri: {
          icon: <User size={iconSize} />,
          bgColor: 'rgba(34, 197, 94, 0.2)', // green
          iconColor: 'rgb(34, 197, 94)',
        },
        bible_passage: {
          icon: <Book size={iconSize} />,
          bgColor: 'rgba(20, 184, 166, 0.2)', // teal
          iconColor: 'rgb(20, 184, 166)',
        },
      }

      const config = nextSlideData?.contentType
        ? iconConfigs[nextSlideData.contentType]
        : null
      if (!config) return null

      return (
        <div
          style={{
            width: containerSize,
            height: containerSize,
            borderRadius: '50%',
            backgroundColor: config.bgColor,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: config.iconColor,
            flexShrink: 0,
            marginRight: gap,
            marginTop: gap * 0.5,
          }}
        >
          {config.icon}
        </div>
      )
    }

    const icon = getContentTypeIcon()
    const iconWidth = icon ? labelHeight * 1.4 : 0

    // Get section background based on content type to make it pop
    const getSectionBackground = (): React.CSSProperties => {
      const backgroundColors: Record<string, string> = {
        song: 'rgba(99, 102, 241, 0.15)', // indigo
        announcement: 'rgba(249, 115, 22, 0.15)', // orange
        versete_tineri: 'rgba(34, 197, 94, 0.15)', // green
        bible_passage: 'rgba(20, 184, 166, 0.15)', // teal
      }

      const bgColor = nextSlideData?.contentType
        ? backgroundColors[nextSlideData.contentType]
        : null

      if (bgColor) {
        return { backgroundColor: bgColor }
      }
      return getBackgroundCSS(ns.background)
    }

    return (
      <div
        key="nextSlide"
        className="absolute overflow-hidden"
        style={{
          left: scaledBounds.x,
          top: scaledBounds.y,
          width: scaledBounds.width,
          height: scaledBounds.height,
          padding,
          display: 'flex',
          flexDirection: 'column',
          gap,
          ...getSectionBackground(),
        }}
      >
        <div
          style={{
            height: labelHeight,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: gap,
          }}
        >
          <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
            <TextContent
              content={getLabelText()}
              style={{
                ...scaleTextStyle(ns.labelStyle, fontScale),
                // Always compress label since it may include title
                compressLines: true,
                lineSeparator: ns.labelStyle.lineSeparator ?? 'space',
              }}
              containerWidth={
                scaledBounds.width - padding * 2 - iconWidth - gap
              }
              containerHeight={labelHeight}
            />
          </div>
          {icon}
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <TextContent
            content={getContentText()}
            style={{
              ...scaleTextStyle(
                ns.contentStyle,
                // Use 1.5x bigger font for versete_tineri
                fontScale *
                  (nextSlideData?.contentType === 'versete_tineri' ? 1.5 : 1),
              ),
              compressLines: shouldCompress,
              lineSeparator: ns.contentStyle.lineSeparator ?? 'space',
            }}
            containerWidth={scaledBounds.width - padding * 2}
            containerHeight={contentHeight}
            isHtml={
              !!nextSlideData?.preview && !nextSlideData?.verseteTineriSummary
            }
          />
        </div>
      </div>
    )
  }

  return (
    <div
      className="relative"
      style={{
        width: containerWidth,
        height: containerHeight,
      }}
    >
      {contentData?.deck && (
        <DeckSlideRenderer
          shown={contentData.deck}
          containerWidth={containerWidth}
          containerHeight={containerHeight}
          withSound={videoSound}
          isVisible={isVisible}
        />
      )}
      {/* First, so the content's text is drawn over it; the screen background
          belongs to the parent and stays below */}
      {contentData?.videoUrl && (
        <ScreenVideo
          url={contentData.videoUrl}
          loop={contentData.videoLoop === true}
          startedAt={contentData.videoStartedAt}
          withSound={videoSound}
        />
      )}
      <ScreenImage
        url={contentData?.imageUrl}
        isVisible={isVisible && !!contentData?.imageUrl}
      />
      {renderClockOverride()}
      {renderMainText()}
      {renderContentText()}
      {renderReferenceText()}
      {renderSongKey()}
      {renderAmen()}
      {renderSongTitle()}
      {renderPersonLabel()}
      {!clockOverride && renderClock()}
      {renderNextSlideSection()}
      {/* Last: the live link's QR code stands in for everything else */}
      <ScreenShareQr
        url={contentData?.shareQrUrl}
        isVisible={isVisible && !!contentData?.shareQrUrl}
        containerHeight={containerHeight}
      />
      {activeChord && (
        <ChordDiagram
          chord={activeChord}
          onClose={() => setActiveChord(null)}
        />
      )}
    </div>
  )
}
