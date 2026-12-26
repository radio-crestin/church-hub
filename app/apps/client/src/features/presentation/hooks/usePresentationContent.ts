import { useCallback, useEffect, useRef, useState } from 'react'

import { useChordVersions } from '~/features/chord-versions/hooks/useChordVersions'
import { sameSlideChords } from '~/features/chord-versions/utils/sameSlideChords'
import { withSlideChords } from '~/features/chord-versions/utils/withSlideChords'
import type { ShownCountdown } from '~/features/countdown/types'
import { isCountdownShown } from '~/features/countdown/utils/isCountdownShown'
import { useTemplatedScreen } from '~/features/slide-templates/hooks/useTemplatedScreen'
import type { DeckShownSlide } from '~/features/slides-deck/types'
import {
  type DeckShownBefore,
  deckShownSlide,
} from '~/features/slides-deck/utils/deckShownSlide'
import type { SlideStyleOverride } from '~/features/songs/types'
import { createLogger } from '~/utils/logger'
import { useContentExit } from './useContentExit'
import {
  type ShownContent,
  useContentTypeHandoff,
} from './useContentTypeHandoff'
import { usePresentationState } from './usePresentationState'
import { type ShareOnScreen, useShareOnScreen } from './useShareOnScreen'
import type { NextSlideData } from '../components/rendering/types'
import { useSongUpdateTimestamp } from '../socket/socketStore'
import type {
  ContentType,
  PresentationBackground,
  PresentationState,
  ScreenBackgroundConfig,
  ScreenWithConfigs,
  SongContentConfig,
  SongLastSlideContentConfig,
  TemporaryContent,
  TemporarySongContent,
} from '../types'
import { resolveSlideChords } from '../utils/resolveSlideChords'
import { type ShownSlide, sharesSlideLines } from '../utils/sharesSlideLines'
import { shownTemplateId } from '../utils/shownTemplateId'
import {
  resolveSongKey,
  resolveSongSlideBody,
  resolveSongSlideContentType,
} from '../utils/songElements'

const logger = createLogger('app:presentation:content')

interface ChordMapping {
  wordIndex: number
  chord: string
}

export interface ContentData {
  mainText?: string
  referenceText?: string
  contentText?: string
  personLabel?: string
  secondaryContentText?: string
  chords?: ChordMapping[] | null
  songKey?: string // Song key ("gama"), populated only on the first slide
  amen?: string // "Amin", populated only on the last slide
  songTitle?: string // The song's title, on every slide of a song
  songTitleNumber?: string // Its songbook and number ("PDC 19"), if it has one
  /**
   * Per-slide text styling for the main text, merged over the screen's own
   * style by the renderer. Undefined means the screen settings apply as-is.
   */
  styleOverrides?: SlideStyleOverride | null
  /** The song's own background (see `resolveScreenBackground`). */
  songBackground?: ScreenBackgroundConfig | null
  /** A presentation's video item, shown full screen (ScreenVideo). */
  videoUrl?: string
  /** The video item plays again from the start until the step changes. */
  videoLoop?: boolean
  /** When the video item was put up (epoch ms), to start it there. */
  videoStartedAt?: number
  /** A gallery image, shown full screen (ScreenImage). */
  imageUrl?: string
  /** A presentation's looping background video (see `resolveScreenBackground`). */
  presentationBackground?: PresentationBackground | null
  /** The countdown shown over it, or as the slide itself (CountdownOverlay). */
  countdown?: ShownCountdown
  /** A Slides item's slide (DeckSlideRenderer). */
  deck?: DeckShownSlide
  /** A live link, shown as a full-screen QR code instead of the content. */
  shareQrUrl?: string
}

interface UsePresentationContentOptions {
  /** The screen drawing the content, with its own template's layouts. */
  screen: ScreenWithConfigs | null | undefined
  /** The live OBS scene: a screen may draw with another template for it. */
  obsSceneName?: string | null
  /** Function to get next verse for bible passages */
  getNextVerse?: (verseId: number) => Promise<{
    bookName: string
    chapter: number
    verse: number
    text: string
  } | null>
  /**
   * Local "preview" override. When provided, the hook renders this content
   * instead of the server presentation state, bypassing projection entirely.
   * Used by the song-detail stage (LivePreview) for Preview mode: an operator
   * stages a slide locally before projecting it. ScreenRenderer never passes
   * this, so external screens are unaffected.
   */
  previewContent?: TemporaryContent | null
  /**
   * Another state to draw, as the screens would, in place of the one they
   * show now: a picture of an earlier slide (features/interrupted-slide).
   */
  state?: PresentationState
  /**
   * A song shows with the chords the viewer picked (their chord version, or
   * the song's own), not the presenter's: a person's own previews. Screens
   * leave it off and show what the presenter picked.
   */
  ownChords?: boolean
}

interface UsePresentationContentResult {
  /**
   * The screen with the template the content is drawn with (an OBS scene's,
   * a presentation's): draw with this one, not the screen passed in.
   */
  screen: ScreenWithConfigs | null | undefined
  contentType: ContentType
  contentData: ContentData
  /** Identity-based key that only changes on slide navigation, not content edits */
  contentKey: string
  isVisible: boolean
  isExitAnimating: boolean
  /**
   * The slide keeps the previous slide's kind of content, background and
   * template and keeps or changes in place some of its lines, so the renderer
   * animates only the lines and words that changed (see sharesSlideLines).
   * False means the whole slide transitions.
   */
  morphLines: boolean
  nextSlideData: NextSlideData | undefined
  /**
   * The previous kind of slide while it fades out before the new one fades
   * in (a song, then a verse, or another template), with the screen it was
   * drawn with; drawn by ScreenContentLayers. Null otherwise.
   */
  leaving: ShownContent<ContentData, NextSlideData | undefined> | null
  /**
   * The live screen share: mount its ScreenShareView (hidden until `shown`)
   * over the content, which stays until the share's first frame is drawn.
   */
  share: ShareOnScreen | null
  /** The song's chords here are the viewer's pick, not the projector's. */
  showsOwnChords: boolean
  /**
   * Until it drew what the presentation state shows: the state still on
   * its way, or its content not drawn yet (an app's first page waits).
   */
  isDrawing: boolean
  presentationState: ReturnType<typeof usePresentationState>['data']
}

/**
 * Builds the renderable content for a single song slide from temporary song
 * content. Pure: returns the content pieces (or null if the slide is missing)
 * without touching React state. Shared by the live temporary-song path and the
 * local Preview-mode override so both render identically.
 */
function buildSongSlideContent(
  data: TemporarySongContent,
  screen: ScreenWithConfigs | null | undefined,
  includeNextSlide: boolean,
): {
  contentType: ContentType
  contentData: ContentData
  contentKey: string
  nextSlide: NextSlideData | undefined
} | null {
  const currentSlide = data.slides[data.currentSlideIndex]
  if (!currentSlide) return null

  const isFirstSlide = data.currentSlideIndex === 0
  const isLastSlide = data.currentSlideIndex === data.slides.length - 1
  const slideContent = currentSlide.content
  const songConfig = screen?.contentConfigs?.song as
    | SongContentConfig
    | undefined
  // Key ("gama") and "Amin" are separate positionable/styleable elements, so
  // they are emitted as their own fields instead of injected into the lyrics.
  const songKeyValue = resolveSongKey(isFirstSlide, data.keyLine, songConfig)
  // Operator's custom "Amin" label (from the "Strofă - Amin" tab).
  const customAmin =
    (
      screen?.contentConfigs?.song_last_slide as
        | SongLastSlideContentConfig
        | undefined
    )?.amen?.text ?? songConfig?.amen?.text
  const { mainText: songMainText, amen: amenValue } = resolveSongSlideBody(
    isLastSlide,
    slideContent,
    customAmin,
  )
  const resolvedChords = resolveSlideChords(data.currentSlideIndex, data.slides)

  let nextSlide: NextSlideData | undefined
  if (includeNextSlide) {
    const next = data.slides[data.currentSlideIndex + 1]
    if (next) {
      nextSlide = { contentType: 'song', preview: next.content }
    } else if (data.nextItemPreview) {
      nextSlide = {
        contentType: data.nextItemPreview.contentType,
        preview: data.nextItemPreview.preview,
      }
    }
  }

  return {
    // First slide WITH a gama → song_first_slide, last slide WITH an amin →
    // song_last_slide; otherwise the plain `song` layout.
    contentType: resolveSongSlideContentType(
      isFirstSlide,
      isLastSlide,
      !!songKeyValue,
      !!amenValue,
    ),
    contentData: {
      mainText: songMainText,
      chords: resolvedChords,
      songKey: songKeyValue,
      amen: amenValue,
      songTitle: data.displayTitle ?? data.title,
      songTitleNumber: data.titleNumber,
      styleOverrides: currentSlide.styleOverrides ?? null,
      songBackground: data.background ?? null,
    },
    contentKey: `song|${data.songId}|${data.currentSlideIndex}`,
    nextSlide,
  }
}

/**
 * Shared hook for managing presentation content display.
 * Used by both LivePreview and ScreenRenderer to ensure consistent behavior.
 *
 * This hook handles:
 * 1. Exit animation timing - delays empty state transition for smooth animations
 * 2. Content fetching - determines what to display based on presentation state
 * 3. Visibility calculation - determines if content should be visible
 * 4. Line morphing - whether a slide change animates only its changed lines
 */
export function usePresentationContent({
  screen: ownScreen,
  obsSceneName = null,
  getNextVerse,
  previewContent = null,
  state,
  ownChords = false,
}: UsePresentationContentOptions): UsePresentationContentResult {
  const { data: liveState, isLoading } = usePresentationState()
  const presentationState = state ?? liveState
  const stateLoading = !state && isLoading
  const shownContent = previewContent ?? presentationState?.temporaryContent
  const { pickedChords } = useChordVersions(
    ownChords && shownContent?.type === 'song'
      ? shownContent.data.songId
      : null,
  )
  const ownChordsFor = (song: TemporarySongContent): TemporarySongContent =>
    pickedChords
      ? { ...song, slides: withSlideChords(song.slides, pickedChords) }
      : song
  // A presentation's (or its item's, or a topic passage's) template, carried
  // by what is shown
  const contentTemplateId = shownTemplateId(
    previewContent ?? presentationState?.temporaryContent,
  )
  const screen = useTemplatedScreen(ownScreen, obsSceneName, contentTemplateId)
  // The projector's own song, drawn here with other chords than it has there
  const liveSong =
    !previewContent && shownContent?.type === 'song' ? shownContent.data : null
  const showsOwnChords =
    !!liveSong &&
    !presentationState?.isHidden &&
    !!screen?.showChords &&
    !sameSlideChords(liveSong.slides, ownChordsFor(liveSong).slides)
  const includeNextSlide = screen?.nextSlideConfig?.enabled ?? false
  const songUpdateTimestamp = useSongUpdateTimestamp()
  // The screen's live link as a QR code, shown over its content, hidden or not
  const shareQrUrl =
    previewContent || !ownScreen
      ? undefined
      : presentationState?.shareQr?.[ownScreen.id]
  const share = useShareOnScreen(
    presentationState?.temporaryContent,
    !previewContent && !presentationState?.isHidden && !shareQrUrl,
  )
  const shareShown = share?.shown ?? false

  const [contentType, setContentType] = useState<ContentType>('empty')
  const [contentData, setContentData] = useState<ContentData>({})
  const [contentKey, setContentKey] = useState('empty')
  const [stateDrawn, setStateDrawn] = useState(false)
  const [nextSlideData, setNextSlideData] = useState<
    NextSlideData | undefined
  >()
  const [morphLines, setMorphLines] = useState(false)
  // The slide shown last, which the next one is compared with for morphLines
  const shownSlideRef = useRef<ShownSlide>({ type: 'empty', data: {} })

  const prevHiddenRef = useRef(presentationState?.isHidden)
  const currentContentTypeRef = useRef<ContentType>(contentType)
  // Tracks whether the previous render was showing a local preview override, so
  // we can clear the stage when preview is dismissed while the real projection
  // is hidden (no visible -> hidden transition to drive the exit animation).
  const prevPreviewRef = useRef<TemporaryContent | null>(previewContent)
  // What this screen showed last, for how a deck slide comes on (played, or
  // drawn as it stands); null until it has seen a presentation state.
  const deckBeforeRef = useRef<DeckShownBefore | null>(null)

  // Keep track of current content type for exit animation calculation
  if (contentType !== 'empty') {
    currentContentTypeRef.current = contentType
  }

  const clearContent = useCallback(() => {
    logger.debug('Exit animation complete, clearing content')
    shownSlideRef.current = { type: 'empty', data: {} }
    setContentData({})
    setContentKey('')
    setContentType('empty')
    setNextSlideData(undefined)
  }, [])
  const {
    isExiting: isExitAnimating,
    beginExit,
    cancelExit,
  } = useContentExit(screen?.contentConfigs, clearContent)

  // Fade the slide out when the presentation is hidden, and back in when it
  // is shown again before the fade is over
  useEffect(() => {
    const wasHidden = prevHiddenRef.current
    const isHidden = presentationState?.isHidden
    prevHiddenRef.current = isHidden

    // While a local preview override drives the stage, the real isHidden state
    // is irrelevant — skip the exit-animation machinery so toggling the real
    // projection (or it being hidden) never clears the staged content.
    if (previewContent) return

    logger.debug(
      `Exit animation effect: wasHidden=${wasHidden}, isHidden=${isHidden}, updatedAt=${presentationState?.updatedAt}`,
    )

    // wasHidden must be explicitly false (not undefined) to count as "was visible"
    // This prevents false triggering on initial load when prevHiddenRef is undefined
    // A QR code stays up while the slide is hidden.
    if (wasHidden === false && isHidden && !shareQrUrl) {
      logger.debug('Transition: visible -> hidden, starting exit animation')
      beginExit(currentContentTypeRef.current)
    }
    if (wasHidden && !isHidden) {
      logger.debug('Transition: hidden -> visible, cancelling exit animation')
      cancelExit()
    }
  }, [
    presentationState?.isHidden,
    previewContent,
    shareQrUrl,
    beginExit,
    cancelExit,
  ])

  // Fetch content based on presentation state
  useEffect(() => {
    // Track if this effect has been superseded by a newer one
    // This prevents stale async operations from setting state
    let isCancelled = false

    // Sets the slide's layout, text and key together, so no path keeps the
    // previous slide's key. An empty key lets the renderer key the slide by its
    // text, so each new verse or announcement still reads as a slide change.
    const showContent = (
      type: ContentType,
      data: ContentData,
      key = '',
    ): void => {
      // The content ended while on screen (stopped, or an empty item): fade
      // the slide out, then clear it, instead of cutting to the empty screen
      if (
        type === 'empty' &&
        shownSlideRef.current.type !== 'empty' &&
        !previewContent
      ) {
        beginExit(currentContentTypeRef.current)
        return
      }
      cancelExit()
      // A presentation's background video stays behind every step it covers.
      const presentationBackground =
        previewContent || presentationState?.isHidden
          ? null
          : presentationState?.temporaryContent?.presentationBackground
      const countdown = (previewContent ?? presentationState?.temporaryContent)
        ?.countdown
      const shown = {
        ...data,
        ...(presentationBackground && { presentationBackground }),
        // The live link's QR code stands in for everything else.
        ...(!data.shareQrUrl && isCountdownShown(countdown) && { countdown }),
      }
      const slide = { type, data: shown, template: contentTemplateId }
      setMorphLines(sharesSlideLines(shownSlideRef.current, slide, screen))
      shownSlideRef.current = slide
      setContentType(type)
      setContentData(shown)
      setContentKey(key)
    }

    const fetchContent = async () => {
      logger.debug(
        `fetchContent called: isHidden=${presentationState?.isHidden}, isExitAnimating=${isExitAnimating}, updatedAt=${presentationState?.updatedAt}`,
      )

      // Preview-mode override: render the locally staged content and skip ALL
      // server-state logic, so the slide shows only in the operator's stage and
      // is never projected. ScreenRenderer never passes previewContent.
      const wasPreview = prevPreviewRef.current
      prevPreviewRef.current = previewContent
      if (previewContent) {
        if (isCancelled) return
        const built =
          previewContent.type === 'song'
            ? buildSongSlideContent(
                ownChordsFor(previewContent.data),
                screen,
                includeNextSlide,
              )
            : null
        if (built) {
          // Distinct key prefix so promoting the staged slide to live (same
          // song/index) still reads as a content change for transitions.
          showContent(
            built.contentType,
            built.contentData,
            `preview|${built.contentKey}`,
          )
          setNextSlideData(includeNextSlide ? built.nextSlide : undefined)
        } else {
          showContent('empty', {})
          setNextSlideData(undefined)
        }
        return
      }

      // Preview was just dismissed while the real projection is hidden — there's
      // no visible→hidden transition to drive the exit animation, so clear the
      // stale staged content now. (When the real state is visible, the normal
      // path below repaints it.)
      if (wasPreview && presentationState?.isHidden) {
        if (isCancelled) return
        showContent('empty', {})
        setNextSlideData(undefined)
        return
      }

      if (!presentationState) {
        logger.debug('No presentation state, setting empty content')
        if (isCancelled) return
        showContent('empty', {})
        setNextSlideData(undefined)
        return
      }

      // How a deck step comes on depends on what was shown before it.
      const live = presentationState.temporaryContent
      const deck =
        live?.type === 'deck_slide' && !presentationState.isHidden
          ? deckShownSlide(live.data, deckBeforeRef.current)
          : null
      if (!presentationState.isHidden || !deckBeforeRef.current) {
        const data = live?.data as DeckShownBefore['step'] | undefined
        deckBeforeRef.current = presentationState.isHidden
          ? { deck: null, step: null }
          : { deck, step: data ?? null }
      }

      // The screen shows its live link's QR code instead of its content
      if (shareQrUrl) {
        if (isCancelled) return
        showContent('empty', { shareQrUrl }, `share-qr|${shareQrUrl}`)
        setNextSlideData(undefined)
        return
      }

      // When hidden, don't fetch new content - check isHidden directly here because
      // isExitAnimating may still be false in the same render cycle that triggered
      // the exit animation (stale closure). isHidden is always current.
      // The exit animation effect will handle transitioning to empty state.
      if (presentationState.isHidden) {
        // The QR code turned off while hidden fades out to nothing.
        if (shownSlideRef.current.data.shareQrUrl && !isCancelled) {
          showContent('empty', {})
          setNextSlideData(undefined)
        }
        logger.debug(
          `Skipping fetch: isHidden=${presentationState.isHidden}, isExitAnimating=${isExitAnimating}`,
        )
        return
      }

      // Check for temporary content first (bypasses queue)
      if (presentationState.temporaryContent) {
        const temp = presentationState.temporaryContent
        logger.debug(`Temporary content detected: type=${temp.type}`)

        if (temp.type === 'bible') {
          const data = temp.data
          const hasSecondary = Boolean(
            data.secondaryText && data.secondaryBookName,
          )

          const chapterVerseMatch = data.reference.match(/(\d+:\d+)/)
          const chapterVerse = chapterVerseMatch?.[1] || ''

          const referenceText = `${data.bookName} ${chapterVerse}`

          // Combine primary + secondary text with empty line
          let contentText = data.text
          if (hasSecondary && data.secondaryText) {
            contentText = `${data.text}\n\n${data.secondaryText}`
          }

          if (isCancelled) return
          showContent('bible', {
            referenceText,
            contentText,
            secondaryContentText: data.secondaryText,
          })

          // Show next verse preview if enabled
          if (includeNextSlide && getNextVerse && data.verseId) {
            try {
              const nextVerse = await getNextVerse(data.verseId)
              if (nextVerse && !isCancelled) {
                const nextReference = `${nextVerse.bookName} ${nextVerse.chapter}:${nextVerse.verse}`
                setNextSlideData({
                  contentType: 'bible',
                  preview: `${nextReference}: ${nextVerse.text}`,
                })
              } else if (!isCancelled) {
                setNextSlideData(undefined)
              }
            } catch {
              if (!isCancelled) setNextSlideData(undefined)
            }
          } else {
            setNextSlideData(undefined)
          }
          return
        }

        if (temp.type === 'song') {
          const built = buildSongSlideContent(
            ownChordsFor(temp.data),
            screen,
            includeNextSlide,
          )
          if (built) {
            if (isCancelled) return
            showContent(built.contentType, built.contentData, built.contentKey)
            if (includeNextSlide) setNextSlideData(built.nextSlide)
            return
          }
        }

        if (temp.type === 'announcement') {
          if (isCancelled) return
          showContent('announcement', { mainText: temp.data.content })
          setNextSlideData(undefined)
          return
        }

        if (temp.type === 'bible_passage') {
          const currentVerse = temp.data.verses[temp.data.currentVerseIndex]
          if (currentVerse && !isCancelled) {
            const reference = `${temp.data.bookName} ${temp.data.startChapter}:${currentVerse.verse}`
            showContent('bible_passage', {
              referenceText: reference,
              contentText: currentVerse.text,
            })

            // Show next verse preview if enabled
            if (includeNextSlide) {
              const nextVerse =
                temp.data.verses[temp.data.currentVerseIndex + 1]
              if (nextVerse) {
                setNextSlideData({
                  contentType: 'bible_passage',
                  preview: `${temp.data.bookName} ${temp.data.startChapter}:${nextVerse.verse}: ${nextVerse.text}`,
                })
              } else {
                setNextSlideData(undefined)
              }
            }
            return
          }
        }

        if (temp.type === 'versete_tineri') {
          const currentEntry = temp.data.entries[temp.data.currentEntryIndex]
          if (currentEntry && !isCancelled) {
            showContent('versete_tineri', {
              personLabel: currentEntry.personName,
              referenceText: currentEntry.reference,
              contentText: currentEntry.text,
            })

            // Show next entry preview if enabled
            if (includeNextSlide) {
              const nextEntry =
                temp.data.entries[temp.data.currentEntryIndex + 1]
              if (nextEntry) {
                setNextSlideData({
                  contentType: 'versete_tineri',
                  preview: nextEntry.personName
                    ? `${nextEntry.personName}: ${nextEntry.reference}`
                    : nextEntry.reference,
                })
              } else {
                setNextSlideData(undefined)
              }
            }
            return
          }
        }

        if (temp.type === 'screen_share') {
          // What is on screen stays until the share's first frame is drawn
          if (isCancelled || !shareShown) return
          showContent('screen_share', {})
          setNextSlideData(undefined)
          return
        }

        // A video item plays full screen over the empty slide, whose own
        // settings (its background, its clock) stay as they are.
        if (temp.type === 'video') {
          if (isCancelled) return
          showContent(
            'empty',
            {
              videoUrl: temp.data.url,
              videoLoop: temp.data.loop === true,
              videoStartedAt: temp.data.startedAt,
            },
            `video|${temp.data.url}`,
          )
          setNextSlideData(undefined)
          return
        }

        // A gallery image, fit full screen over the empty slide, like a video.
        if (temp.type === 'image') {
          if (isCancelled) return
          showContent(
            'empty',
            { imageUrl: temp.data.url },
            `image|${temp.data.url}`,
          )
          setNextSlideData(undefined)
          return
        }

        // A Slides item's slide draws itself, with its own design.
        if (deck) {
          if (isCancelled) return
          showContent('deck_slide', { deck }, deck.key)
          setNextSlideData(undefined)
          return
        }

        // A scene item (e.g. "Solo") switches OBS and projects the empty
        // slide, with that slide's own settings such as its clock. There is
        // no "scene" slide layout to render.
        if (temp.type === 'scene') {
          if (isCancelled) return
          showContent('empty', {})
          setNextSlideData(undefined)
          return
        }
      }

      // Nothing temporary is presented: show empty
      if (isCancelled) return
      showContent('empty', {})
      setNextSlideData(undefined)
    }

    fetchContent().finally(() => {
      if (!isCancelled && presentationState) setStateDrawn(true)
    })

    // Cleanup: mark this effect as cancelled so stale async ops don't set state
    return () => {
      isCancelled = true
    }
  }, [
    presentationState?.currentSongSlideId,
    presentationState?.isHidden,
    presentationState?.updatedAt,
    // Include temporaryContent to ensure re-render when navigating temporary songs/bible
    presentationState?.temporaryContent,
    // The content is built from the screen's settings (the configured "Amin"
    // label, whether the key line shows, which layout a slide gets). The screen
    // often loads after the presentation state — always in the previews, which
    // look the screen up from the screen list first — so without this the
    // content keeps whatever it was built with before the settings arrived and
    // a preview disagrees with the projection until the next slide change.
    screen,
    isExitAnimating,
    // Refetch when a song is updated via WebSocket
    songUpdateTimestamp,
    includeNextSlide,
    getNextVerse,
    previewContent,
    // The viewer's own chord version pick, for their previews.
    pickedChords,
    beginExit,
    cancelExit,
    shareShown,
    shareQrUrl,
  ])

  // Calculate visibility
  // Hidden the moment the presentation is, so every text element starts its
  // exit fade at once (AnimatedText keeps drawing the slide while it fades).
  // The content itself stays until the fade is over (the exit effect above),
  // so the slide's layout stays mounted under its fade.
  const hasContent = Object.keys(contentData).length > 0
  const isVisible = previewContent
    ? // Staged preview is always shown locally regardless of the real
      // projection's hidden state.
      hasContent
    : (!presentationState?.isHidden || !!shareQrUrl) &&
      !isExitAnimating &&
      hasContent

  logger.debug(
    `Render state: isVisible=${isVisible}, hasContent=${hasContent}, isHidden=${presentationState?.isHidden}, isExitAnimating=${isExitAnimating}, contentType=${contentType}, updatedAt=${presentationState?.updatedAt}`,
  )

  const shown = useContentTypeHandoff(
    { contentType, contentData, contentKey, nextSlideData, screen },
    isVisible,
  )

  return {
    ...shown,
    screen,
    morphLines,
    isExitAnimating,
    share,
    showsOwnChords,
    presentationState,
    isDrawing: stateLoading || (presentationState !== undefined && !stateDrawn),
  }
}
