import { eq, sql } from 'drizzle-orm'

import { clearSlideHighlights, parseSlideHighlights } from './highlights'
import { presentedSongSlides } from './presentedSongSlides'
import { secondaryVerseFields } from './secondaryVerseFields'
import { getShareQr } from './shareQr'
import { stepScheduleItemIndex } from './step-schedule-item-index'
import { stepTopicVerse } from './stepTopicVerse'
import type {
  PresentationBackground,
  PresentationState,
  PresentTemporaryAnnouncementInput,
  PresentTemporaryBibleInput,
  PresentTemporaryBiblePassageInput,
  PresentTemporarySceneInput,
  PresentTemporaryScreenShareInput,
  PresentTemporarySongInput,
  PresentTemporaryVerseteTineriInput,
  TemporaryBibleContent,
  TemporaryBiblePassageContent,
  TemporaryContent,
  TemporarySongContent,
  TemporaryVerseteTineriContent,
  UpdatePresentationStateInput,
} from './types'
import { withPresentationTemplate } from './withPresentationTemplate'
import { withTopicTemplates } from './withTopicTemplates'
import { getDatabase, getRawDatabase } from '../../db'
import {
  presentationState,
  songCategories,
  songSlides,
  songs,
} from '../../db/schema'
import { createLogger } from '../../utils/logger'
import { getChordChoice } from '../chord-versions/getChordChoice'
import type { ShownCountdown } from '../countdown/types'
import { parseSongBackground } from '../songs/parseSongBackground'
import { resolveSongTitleParts } from '../songs/resolveSongTitleParts'

const logger = createLogger('presentation-state')

// Track last navigation timestamp to prevent race conditions
let lastNavigationTimestamp = 0

// Track the last song ID that was counted for presentation
// This prevents counting multiple times when navigating between slides of the same song
let lastCountedSongId: number | null = null

// Callback to notify when a song is presented (for WebSocket broadcast)
let onSongPresentedCallback: ((songId: number) => void) | null = null

/**
 * Sets a callback to be called when a song is presented.
 * Used by WebSocket module to broadcast song updates without circular dependencies.
 */
export function setOnSongPresentedCallback(
  callback: ((songId: number) => void) | null,
): void {
  onSongPresentedCallback = callback
}

// Callback to notify when a presentation's step goes up (its music starts)
let onScheduleStepPresentedCallback:
  | ((scheduleId: number, stepIndex: number) => void)
  | null = null

/**
 * Sets a callback called when a step of a presentation (its `scheduleId` and
 * `scheduleItemIndex`) goes up, from its runner or from any page.
 */
export function setOnScheduleStepPresentedCallback(
  callback: ((scheduleId: number, stepIndex: number) => void) | null,
): void {
  onScheduleStepPresentedCallback = callback
}

// Finds the background video behind a presentation's step
let scheduleBackgroundResolver:
  | ((scheduleId: number, stepIndex: number) => PresentationBackground | null)
  | null = null

/** Sets how the background video behind a presentation's step is found. */
export function setScheduleBackgroundResolver(
  resolver:
    | ((scheduleId: number, stepIndex: number) => PresentationBackground | null)
    | null,
): void {
  scheduleBackgroundResolver = resolver
}

/**
 * The content with its presentation's background video: the one it had for
 * the same step, else found anew; none outside a presentation.
 */
function withPresentationBackground(
  content: TemporaryContent | null,
  before: TemporaryContent | null,
): TemporaryContent | null {
  if (!content) return content
  const step = scheduleStepOf(content)
  if (!step) return { ...content, presentationBackground: null }
  const sameStep = scheduleStepOf(before)
  const presentationBackground =
    before?.presentationBackground !== undefined &&
    sameStep?.scheduleId === step.scheduleId &&
    sameStep.scheduleItemIndex === step.scheduleItemIndex
      ? before.presentationBackground
      : (scheduleBackgroundResolver?.(
          step.scheduleId,
          step.scheduleItemIndex,
        ) ?? null)
  return { ...content, presentationBackground }
}

// Finds the countdown over a presentation's step
let scheduleCountdownResolver:
  | ((
      scheduleId: number,
      stepIndex: number,
      before: ShownCountdown | null,
    ) => ShownCountdown | null)
  | null = null

/** Sets how the countdown over a presentation's step is found. */
export function setScheduleCountdownResolver(
  resolver: typeof scheduleCountdownResolver,
): void {
  scheduleCountdownResolver = resolver
}

/**
 * The content with its countdown: the one it comes with (a countdown slide, a
 * countdown changed while shown), else the one over its presentation's step.
 */
function withPresentationCountdown(
  content: TemporaryContent | null,
  before: TemporaryContent | null,
): TemporaryContent | null {
  if (!content || content.countdown !== undefined) return content
  const step = scheduleStepOf(content)
  const countdown = step
    ? scheduleCountdownResolver?.(
        step.scheduleId,
        step.scheduleItemIndex,
        before?.countdown ?? null,
      )
    : null
  return { ...content, countdown: countdown ?? null }
}

/** The presentation step a temporary content is, if it is one. */
function scheduleStepOf(content: TemporaryContent | null) {
  const data = content?.data
  if (!data || !('scheduleId' in data)) return null
  const { scheduleId, scheduleItemIndex } = data
  if (scheduleId == null || scheduleItemIndex == null) return null
  return { scheduleId, scheduleItemIndex }
}

/**
 * Generates a unique, monotonically increasing timestamp in milliseconds.
 * Ensures each update gets a strictly greater timestamp even within same millisecond.
 */
let lastUpdatedAtTimestamp = 0
function getUniqueUpdatedAt(): number {
  const now = Date.now()
  // If called within the same millisecond, increment to ensure uniqueness
  if (now <= lastUpdatedAtTimestamp) {
    lastUpdatedAtTimestamp++
  } else {
    lastUpdatedAtTimestamp = now
  }
  return lastUpdatedAtTimestamp
}

/**
 * Gets the song ID for a given slide ID
 */
function getSongIdFromSlide(songSlideId: number): number | null {
  try {
    const db = getDatabase()
    const slide = db
      .select({ songId: songSlides.songId })
      .from(songSlides)
      .where(eq(songSlides.id, songSlideId))
      .get()
    return slide?.songId ?? null
  } catch (error) {
    logger.error(`Failed to get song ID from slide: ${error}`)
    return null
  }
}

/**
 * Increments the presentation count for a song
 * Only increments if it's a different song than the last counted one,
 * or if coming out of hidden state (resuming presentation)
 */
function incrementSongPresentationCount(
  songId: number,
  isResumingFromHidden: boolean,
): void {
  try {
    // Skip if this song was already counted and we're not resuming from hidden
    if (songId === lastCountedSongId && !isResumingFromHidden) {
      logger.debug(
        `Skipping presentation count increment - same song ${songId}, not resuming`,
      )
      return
    }

    const db = getDatabase()
    db.update(songs)
      .set({
        presentationCount: sql`${songs.presentationCount} + 1`,
        lastPresentedAt: sql`(unixepoch())`,
      })
      .where(eq(songs.id, songId))
      .run()

    lastCountedSongId = songId
    logger.debug(
      `Incremented presentation count for song ${songId} (resuming: ${isResumingFromHidden})`,
    )

    // Notify WebSocket to broadcast song update
    if (onSongPresentedCallback) {
      onSongPresentedCallback(songId)
    }
  } catch (error) {
    logger.error(`Failed to increment presentation count: ${error}`)
  }
}

/**
 * Parses temporary content from JSON string
 */
function parseTemporaryContent(json: string | null): TemporaryContent | null {
  if (!json) return null
  try {
    return JSON.parse(json) as TemporaryContent
  } catch {
    return null
  }
}

/**
 * Converts database record to API format
 */
export function toPresentationState(
  record: typeof presentationState.$inferSelect,
): PresentationState {
  return {
    currentSongSlideId: record.currentSongSlideId,
    lastSongSlideId: record.lastSongSlideId,
    isPresenting: record.isPresenting,
    isHidden: record.isHidden,
    temporaryContent: parseTemporaryContent(record.temporaryContent),
    slideHighlights: parseSlideHighlights(record.slideHighlights),
    // updatedAt is already stored as milliseconds (number)
    updatedAt: record.updatedAt,
    shareQr: getShareQr(),
  }
}

/** The state before anything was ever presented. */
function emptyPresentationState(): PresentationState {
  return {
    currentSongSlideId: null,
    lastSongSlideId: null,
    isPresenting: false,
    isHidden: false,
    temporaryContent: null,
    slideHighlights: [],
    updatedAt: Date.now(),
    shareQr: getShareQr(),
  }
}

/**
 * Gets the current presentation state
 */
export function getPresentationState(): PresentationState {
  try {
    logger.debug('Getting presentation state')

    const db = getDatabase()
    const record = db
      .select()
      .from(presentationState)
      .where(eq(presentationState.id, 1))
      .get()

    if (!record) return emptyPresentationState()

    return toPresentationState(record)
  } catch (error) {
    logger.error(`Failed to get presentation state: ${error}`)
    return emptyPresentationState()
  }
}

/**
 * Updates the presentation state
 */
export function updatePresentationState(
  input: UpdatePresentationStateInput,
): PresentationState {
  try {
    logger.debug('Updating presentation state')

    const db = getDatabase()
    const now = getUniqueUpdatedAt()
    const current = getPresentationState()

    const currentSongSlideId =
      input.currentSongSlideId !== undefined
        ? input.currentSongSlideId
        : current.currentSongSlideId
    const lastSongSlideId =
      input.lastSongSlideId !== undefined
        ? input.lastSongSlideId
        : current.lastSongSlideId
    const isPresenting =
      input.isPresenting !== undefined
        ? input.isPresenting
        : current.isPresenting
    const isHidden =
      input.isHidden !== undefined ? input.isHidden : current.isHidden

    // Handle temporary content
    const temporaryContent: TemporaryContent | null =
      input.temporaryContent !== undefined
        ? withPresentationCountdown(
            withPresentationBackground(
              withTopicTemplates(
                withPresentationTemplate(input.temporaryContent),
              ),
              current.temporaryContent,
            ),
            current.temporaryContent,
          )
        : current.temporaryContent

    const temporaryContentJson = temporaryContent
      ? JSON.stringify(temporaryContent)
      : null

    db.insert(presentationState)
      .values({
        id: 1,
        currentSongSlideId,
        lastSongSlideId,
        isPresenting,
        isHidden,
        temporaryContent: temporaryContentJson,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: presentationState.id,
        set: {
          currentSongSlideId,
          lastSongSlideId,
          isPresenting,
          isHidden,
          temporaryContent: temporaryContentJson,
          updatedAt: now,
        },
      })
      .run()

    const step = scheduleStepOf(temporaryContent)
    const before = scheduleStepOf(current.temporaryContent)
    if (
      step &&
      (step.scheduleId !== before?.scheduleId ||
        step.scheduleItemIndex !== before?.scheduleItemIndex)
    ) {
      onScheduleStepPresentedCallback?.(step.scheduleId, step.scheduleItemIndex)
    }

    // Track presentation count for song slides
    // Only count when:
    // 1. A slide is being displayed (not hidden)
    // 2. It's a different song than the last counted one, OR
    // 3. We're resuming from hidden state (showing again after hide)
    if (input.currentSongSlideId && !isHidden) {
      const songId = getSongIdFromSlide(input.currentSongSlideId)
      if (songId) {
        // Check if we're resuming from hidden (was hidden, now showing)
        const isResumingFromHidden = current.isHidden && !isHidden
        incrementSongPresentationCount(songId, isResumingFromHidden)
      }
    }

    logger.info('Presentation state updated')
    return getPresentationState()
  } catch (error) {
    logger.error(`Failed to update presentation state: ${error}`)
    return getPresentationState()
  }
}

/**
 * Stops the current presentation
 */
export function stopPresentation(): PresentationState {
  try {
    logger.debug('Stopping presentation')

    // Reset the last counted song ID so the next presentation counts as new
    lastCountedSongId = null

    return updatePresentationState({
      isPresenting: false,
      currentSongSlideId: null,
      temporaryContent: null,
    })
  } catch (error) {
    logger.error(`Failed to stop presentation: ${error}`)
    return getPresentationState()
  }
}

/**
 * Clears the current slide (shows blank/clock)
 * Saves currentSongSlideId to lastSongSlideId for restoration
 * Also clears all slide highlights
 */
export function clearSlide(): PresentationState {
  try {
    logger.debug('Clearing current slide (hiding)')

    const current = getPresentationState()

    // Clear all highlights when hiding
    clearSlideHighlights()

    // Save current song slide ID for restoration, then set hidden state
    return updatePresentationState({
      // Save the current song slide ID so we can restore the exact slide
      lastSongSlideId: current.currentSongSlideId ?? current.lastSongSlideId,
      isHidden: true,
    })
  } catch (error) {
    logger.error(`Failed to clear slide: ${error}`)
    return getPresentationState()
  }
}

/**
 * Shows the presentation (restores from hidden state)
 * Simply sets isHidden to false - the current slide IDs are preserved
 */
export function showSlide(): PresentationState {
  try {
    logger.debug('Showing presentation (unhiding)')

    return updatePresentationState({
      isHidden: false,
    })
  } catch (error) {
    logger.error(`Failed to show slide: ${error}`)
    return getPresentationState()
  }
}

// ============================================================================
// TEMPORARY CONTENT FUNCTIONS (bypass queue for instant display)
// ============================================================================

/**
 * Presents a Bible verse temporarily
 */
export function presentTemporaryBible(
  input: PresentTemporaryBibleInput,
): PresentationState {
  try {
    logger.debug(`Presenting temporary Bible verse: ${input.reference}`)

    // Reset navigation timestamp when presenting new content
    lastNavigationTimestamp = 0

    const temporaryContent: TemporaryContent = {
      type: 'bible',
      data: {
        verseId: input.verseId,
        reference: input.reference,
        text: input.text,
        translationAbbreviation: input.translationAbbreviation,
        bookName: input.bookName,
        translationId: input.translationId,
        bookId: input.bookId,
        bookCode: input.bookCode,
        chapter: input.chapter,
        currentVerseIndex: input.currentVerseIndex,
        // Secondary version (optional)
        secondaryText: input.secondaryText,
        secondaryBookName: input.secondaryBookName,
        secondaryTranslationAbbreviation:
          input.secondaryTranslationAbbreviation,
        // A topic's verse: drawn with its template (withTopicTemplates); the
        // verses stepped to from it keep it (they spread this data).
        topic: input.topic,
      },
    }

    return updatePresentationState({
      temporaryContent,
      currentSongSlideId: null,
      isHidden: false,
      isPresenting: true,
    })
  } catch (error) {
    logger.error(`Failed to present temporary Bible verse: ${error}`)
    return getPresentationState()
  }
}

/**
 * The title shown in the projector's corner and the songbook and number a
 * screen may show before it, read fresh so an edit reaches them.
 */
function readSongTitleParts(songId: number) {
  const song = getDatabase()
    .select({
      title: songs.title,
      hymnNumber: songs.hymnNumber,
      sourceFilename: songs.sourceFilename,
      categoryName: songCategories.name,
    })
    .from(songs)
    .leftJoin(songCategories, eq(songCategories.id, songs.categoryId))
    .where(eq(songs.id, songId))
    .get()
  const parts = song ? resolveSongTitleParts(song) : undefined
  return { displayTitle: parts?.title, titleNumber: parts?.number }
}

/**
 * Presents a song temporarily
 * Fetches song and slides from database
 */
export function presentTemporarySong(
  input: PresentTemporarySongInput,
): PresentationState {
  try {
    logger.debug(`Presenting temporary song: ${input.songId}`)

    // Reset navigation timestamp when presenting new content
    lastNavigationTimestamp = 0

    const db = getDatabase()

    // Fetch song details
    const song = db
      .select({
        id: songs.id,
        title: songs.title,
        keyLine: songs.keyLine,
        background: songs.background,
      })
      .from(songs)
      .where(eq(songs.id, input.songId))
      .get()

    if (!song) {
      logger.error(`Song not found: ${input.songId}`)
      return getPresentationState()
    }

    const chordVersionId = input.presenterUserId
      ? getChordChoice(input.presenterUserId, input.songId)
      : null
    const expandedSlides = presentedSongSlides(input.songId, chordVersionId)
    if (expandedSlides.length === 0) {
      logger.warning(`Song has no slides: ${input.songId}`)
      return getPresentationState()
    }

    // Determine starting slide index (clamp to valid range)
    const startIndex =
      input.slideIndex !== undefined
        ? Math.max(0, Math.min(input.slideIndex, expandedSlides.length - 1))
        : 0

    const temporaryContent: TemporaryContent = {
      type: 'song',
      data: {
        songId: song.id,
        title: song.title,
        ...readSongTitleParts(song.id),
        keyLine: song.keyLine,
        background: parseSongBackground(song.background),
        slides: expandedSlides,
        currentSlideIndex: startIndex,
        nextItemPreview: input.nextItemPreview,
        scheduleId: input.scheduleId,
        scheduleItemIndex: input.scheduleItemIndex,
        presenterUserId: input.presenterUserId,
        chordVersionId,
      },
    }

    // Track presentation count for the song (only if different song or not yet counted)
    if (input.songId !== lastCountedSongId) {
      db.update(songs)
        .set({
          presentationCount: sql`${songs.presentationCount} + 1`,
          lastPresentedAt: sql`(unixepoch())`,
        })
        .where(eq(songs.id, input.songId))
        .run()
      lastCountedSongId = input.songId
      logger.debug(
        `Incremented presentation count for temporary song ${input.songId}`,
      )

      // Notify WebSocket to broadcast song update
      if (onSongPresentedCallback) {
        onSongPresentedCallback(input.songId)
      }
    }

    return updatePresentationState({
      temporaryContent,
      currentSongSlideId: null,
      isHidden: false,
      isPresenting: true,
    })
  } catch (error) {
    logger.error(`Failed to present temporary song: ${error}`)
    return getPresentationState()
  }
}

/**
 * Navigates within temporary content (next/prev)
 * Uses requestTimestamp to prevent race conditions when navigating rapidly
 */
export function navigateTemporary(
  direction: 'next' | 'prev',
  requestTimestamp: number,
): PresentationState {
  try {
    logger.debug(
      `Navigating temporary content: ${direction}, timestamp: ${requestTimestamp}`,
    )

    // Reject stale requests (race condition prevention)
    if (requestTimestamp <= lastNavigationTimestamp) {
      logger.debug(
        `Ignoring stale navigation request: ${requestTimestamp} <= ${lastNavigationTimestamp}`,
      )
      return getPresentationState()
    }

    // Update last navigation timestamp
    lastNavigationTimestamp = requestTimestamp

    const current = getPresentationState()

    if (!current.temporaryContent) {
      logger.warning('Cannot navigate: no temporary content')
      return current
    }

    if (current.temporaryContent.type === 'bible') {
      return navigateTemporaryBible(current.temporaryContent.data, direction)
    }

    if (current.temporaryContent.type === 'song') {
      return navigateTemporarySong(current.temporaryContent.data, direction)
    }

    if (current.temporaryContent.type === 'bible_passage') {
      return navigateTemporaryBiblePassage(
        current.temporaryContent.data,
        direction,
      )
    }

    if (current.temporaryContent.type === 'versete_tineri') {
      return navigateTemporaryVerseteTineri(
        current.temporaryContent.data,
        direction,
      )
    }

    // Announcement has no navigation (single slide)
    if (current.temporaryContent.type === 'announcement') {
      logger.debug('Announcement has no navigation')
      return current
    }

    return current
  } catch (error) {
    logger.error(`Failed to navigate temporary content: ${error}`)
    return getPresentationState()
  }
}

/**
 * Navigates within temporary Bible content: a verse presented from a topic
 * through the topic's passages (hidden past the last, as a song is), any
 * other through its chapter.
 */
function navigateTemporaryBible(
  data: TemporaryBibleContent,
  direction: 'next' | 'prev',
): PresentationState {
  const step = data.topic ? stepTopicVerse(data, data.topic, direction) : null
  if (step === 'end') {
    logger.info('Reached end of Bible topic, hiding temporary presentation')
    return updatePresentationState({ temporaryContent: null, isHidden: true })
  }
  if (step === 'start') return getPresentationState()
  if (step) {
    return updatePresentationState({
      temporaryContent: { type: 'bible', data: step },
    })
  }
  // No topic's verse (or no longer one of its topic's): it leaves the topic.
  return navigateChapterVerse({ ...data, topic: undefined }, direction)
}

/**
 * Navigates to the next or previous verse of the chapter, on into the
 * neighbouring chapter or book at its ends
 */
function navigateChapterVerse(
  data: TemporaryBibleContent,
  direction: 'next' | 'prev',
): PresentationState {
  const rawDb = getRawDatabase()

  // Get verses in the current chapter
  const chapterVerses = rawDb
    .query(
      `
    SELECT id, verse, text
    FROM bible_verses
    WHERE translation_id = ? AND book_id = ? AND chapter = ?
    ORDER BY verse ASC
  `,
    )
    .all(data.translationId, data.bookId, data.chapter) as {
    id: number
    verse: number
    text: string
  }[]

  const newIndex =
    direction === 'next'
      ? data.currentVerseIndex + 1
      : data.currentVerseIndex - 1

  // If within current chapter
  const newVerse = chapterVerses[newIndex]
  if (newVerse) {
    const reference = `${data.bookName} ${data.chapter}:${newVerse.verse} - ${data.translationAbbreviation}`

    const temporaryContent: TemporaryContent = {
      type: 'bible',
      data: {
        ...data,
        verseId: newVerse.id,
        reference,
        text: newVerse.text,
        currentVerseIndex: newIndex,
        ...secondaryVerseFields(data.secondaryTranslationAbbreviation, {
          bookCode: data.bookCode,
          chapter: data.chapter,
          verse: newVerse.verse,
        }),
      },
    }

    return updatePresentationState({ temporaryContent })
  }

  // Handle chapter boundary
  if (direction === 'next') {
    return navigateToNextChapterOrBook(rawDb, data)
  }

  // direction === 'prev' and at start of chapter
  return navigateToPrevChapterOrBook(rawDb, data)
}

/**
 * Navigates to the next chapter (or first chapter of the next book)
 */
function navigateToNextChapterOrBook(
  rawDb: ReturnType<typeof getRawDatabase>,
  data: TemporaryBibleContent,
): PresentationState {
  // Check if there's a next chapter in the current book
  const book = rawDb
    .query(
      `SELECT chapter_count, book_order FROM bible_books WHERE translation_id = ? AND id = ?`,
    )
    .get(data.translationId, data.bookId) as {
    chapter_count: number
    book_order: number
  } | null

  if (book && data.chapter < book.chapter_count) {
    // Move to first verse of next chapter (same book)
    const nextChapter = data.chapter + 1
    return navigateToChapterFirstVerse(
      rawDb,
      data,
      data.bookId,
      data.bookCode,
      data.bookName,
      nextChapter,
    )
  }

  // End of book - try first chapter of next book
  if (book) {
    const nextBook = rawDb
      .query(
        `SELECT id, book_code, book_name FROM bible_books WHERE translation_id = ? AND book_order = ?`,
      )
      .get(data.translationId, book.book_order + 1) as {
      id: number
      book_code: string
      book_name: string
    } | null

    if (nextBook) {
      logger.info(`Moving to next book: ${nextBook.book_name}`)
      return navigateToChapterFirstVerse(
        rawDb,
        data,
        nextBook.id,
        nextBook.book_code,
        nextBook.book_name,
        1,
      )
    }
  }

  // No next book - end of Bible, hide presentation
  logger.info('Reached end of Bible, hiding temporary presentation')
  return updatePresentationState({ temporaryContent: null, isHidden: true })
}

/**
 * Navigates to the previous chapter (or last chapter of the previous book)
 */
function navigateToPrevChapterOrBook(
  rawDb: ReturnType<typeof getRawDatabase>,
  data: TemporaryBibleContent,
): PresentationState {
  if (data.chapter > 1) {
    // Move to last verse of previous chapter (same book)
    return navigateToChapterLastVerse(
      rawDb,
      data,
      data.bookId,
      data.bookCode,
      data.bookName,
      data.chapter - 1,
    )
  }

  // Start of book - try last chapter of previous book
  const book = rawDb
    .query(
      `SELECT book_order FROM bible_books WHERE translation_id = ? AND id = ?`,
    )
    .get(data.translationId, data.bookId) as { book_order: number } | null

  if (book) {
    const prevBook = rawDb
      .query(
        `SELECT id, book_code, book_name, chapter_count FROM bible_books WHERE translation_id = ? AND book_order = ?`,
      )
      .get(data.translationId, book.book_order - 1) as {
      id: number
      book_code: string
      book_name: string
      chapter_count: number
    } | null

    if (prevBook) {
      logger.info(`Moving to previous book: ${prevBook.book_name}`)
      return navigateToChapterLastVerse(
        rawDb,
        data,
        prevBook.id,
        prevBook.book_code,
        prevBook.book_name,
        prevBook.chapter_count,
      )
    }
  }

  // No previous book - stay on first verse
  return getPresentationState()
}

/**
 * Navigates to the first verse of a given chapter
 */
function navigateToChapterFirstVerse(
  rawDb: ReturnType<typeof getRawDatabase>,
  data: TemporaryBibleContent,
  bookId: number,
  bookCode: string,
  bookName: string,
  chapter: number,
): PresentationState {
  const verse = rawDb
    .query(
      `SELECT id, verse, text FROM bible_verses WHERE translation_id = ? AND book_id = ? AND chapter = ? ORDER BY verse ASC LIMIT 1`,
    )
    .get(data.translationId, bookId, chapter) as {
    id: number
    verse: number
    text: string
  } | null

  if (!verse) {
    return getPresentationState()
  }

  const reference = `${bookName} ${chapter}:${verse.verse} - ${data.translationAbbreviation}`
  return updatePresentationState({
    temporaryContent: {
      type: 'bible',
      data: {
        ...data,
        verseId: verse.id,
        reference,
        text: verse.text,
        bookId,
        bookCode,
        bookName,
        chapter,
        currentVerseIndex: 0,
        ...secondaryVerseFields(data.secondaryTranslationAbbreviation, {
          bookCode,
          chapter,
          verse: verse.verse,
        }),
      },
    },
  })
}

/**
 * Navigates to the last verse of a given chapter
 */
function navigateToChapterLastVerse(
  rawDb: ReturnType<typeof getRawDatabase>,
  data: TemporaryBibleContent,
  bookId: number,
  bookCode: string,
  bookName: string,
  chapter: number,
): PresentationState {
  const verses = rawDb
    .query(
      `SELECT id, verse, text FROM bible_verses WHERE translation_id = ? AND book_id = ? AND chapter = ? ORDER BY verse ASC`,
    )
    .all(data.translationId, bookId, chapter) as {
    id: number
    verse: number
    text: string
  }[]

  const lastVerse = verses.at(-1)
  if (!lastVerse) {
    return getPresentationState()
  }

  const reference = `${bookName} ${chapter}:${lastVerse.verse} - ${data.translationAbbreviation}`
  return updatePresentationState({
    temporaryContent: {
      type: 'bible',
      data: {
        ...data,
        verseId: lastVerse.id,
        reference,
        text: lastVerse.text,
        bookId,
        bookCode,
        bookName,
        chapter,
        currentVerseIndex: verses.length - 1,
        ...secondaryVerseFields(data.secondaryTranslationAbbreviation, {
          bookCode,
          chapter,
          verse: lastVerse.verse,
        }),
      },
    },
  })
}

/**
 * Navigates within temporary song content
 */
function navigateTemporarySong(
  data: TemporarySongContent,
  direction: 'next' | 'prev',
): PresentationState {
  const newIndex =
    direction === 'next'
      ? data.currentSlideIndex + 1
      : data.currentSlideIndex - 1

  // If at end of song, hide presentation
  if (newIndex >= data.slides.length) {
    logger.info('Reached end of song, hiding temporary presentation')
    return updatePresentationState({
      temporaryContent: null,
      isHidden: true,
    })
  }

  // If at start, stay on first slide
  if (newIndex < 0) {
    return getPresentationState()
  }

  const temporaryContent: TemporaryContent = {
    type: 'song',
    data: {
      ...data,
      currentSlideIndex: newIndex,
      scheduleItemIndex: stepScheduleItemIndex(
        data.scheduleItemIndex,
        data.currentSlideIndex,
        newIndex,
      ),
    },
  }

  return updatePresentationState({ temporaryContent })
}

/**
 * Navigates within temporary Bible passage content
 */
function navigateTemporaryBiblePassage(
  data: TemporaryBiblePassageContent,
  direction: 'next' | 'prev',
): PresentationState {
  const newIndex =
    direction === 'next'
      ? data.currentVerseIndex + 1
      : data.currentVerseIndex - 1

  // If at end of passage, hide presentation
  if (newIndex >= data.verses.length) {
    logger.info('Reached end of Bible passage, hiding temporary presentation')
    return updatePresentationState({
      temporaryContent: null,
      isHidden: true,
    })
  }

  // If at start, stay on first verse
  if (newIndex < 0) {
    return getPresentationState()
  }

  const temporaryContent: TemporaryContent = {
    type: 'bible_passage',
    data: {
      ...data,
      currentVerseIndex: newIndex,
      scheduleItemIndex: stepScheduleItemIndex(
        data.scheduleItemIndex,
        data.currentVerseIndex,
        newIndex,
      ),
    },
  }

  return updatePresentationState({ temporaryContent })
}

/**
 * Moves a looping Versete Biblice slideshow on to its next verse. Called by
 * its timer (verse-loop.ts), so it skips navigateTemporary's check against a
 * client's request timestamp.
 */
export function advanceVerseLoop(): PresentationState {
  const current = getPresentationState()
  if (current.temporaryContent?.type !== 'versete_tineri') return current
  return navigateTemporaryVerseteTineri(current.temporaryContent.data, 'next')
}

/**
 * Navigates within temporary versete tineri content
 */
function navigateTemporaryVerseteTineri(
  data: TemporaryVerseteTineriContent,
  direction: 'next' | 'prev',
): PresentationState {
  const step = direction === 'next' ? 1 : -1
  const count = data.entries.length
  // A loop wraps around at both ends instead of stopping.
  const newIndex = data.loop
    ? (data.currentEntryIndex + step + count) % count
    : data.currentEntryIndex + step

  // If at end of entries, hide presentation
  if (newIndex >= count) {
    logger.info('Reached end of versete tineri, hiding temporary presentation')
    return updatePresentationState({
      temporaryContent: null,
      isHidden: true,
    })
  }

  // If at start, stay on first entry
  if (newIndex < 0) {
    return getPresentationState()
  }

  const temporaryContent: TemporaryContent = {
    type: 'versete_tineri',
    data: {
      ...data,
      currentEntryIndex: newIndex,
      scheduleItemIndex: stepScheduleItemIndex(
        data.scheduleItemIndex,
        data.currentEntryIndex,
        newIndex,
      ),
    },
  }

  return updatePresentationState({ temporaryContent })
}

/**
 * Clears temporary content
 */
export function clearTemporaryContent(): PresentationState {
  try {
    logger.debug('Clearing temporary content')

    // Reset the last counted song ID so the next presentation counts as new
    lastCountedSongId = null

    return updatePresentationState({
      temporaryContent: null,
      isHidden: true,
    })
  } catch (error) {
    logger.error(`Failed to clear temporary content: ${error}`)
    return getPresentationState()
  }
}

/**
 * Presents an announcement temporarily
 */
export function presentTemporaryAnnouncement(
  input: PresentTemporaryAnnouncementInput,
): PresentationState {
  try {
    logger.debug('Presenting temporary announcement')

    // Reset navigation timestamp when presenting new content
    lastNavigationTimestamp = 0

    const temporaryContent: TemporaryContent = {
      type: 'announcement',
      data: {
        content: input.content,
        nextItemPreview: input.nextItemPreview,
        scheduleId: input.scheduleId,
        scheduleItemIndex: input.scheduleItemIndex,
      },
    }

    return updatePresentationState({
      temporaryContent,
      currentSongSlideId: null,
      isHidden: false,
      isPresenting: true,
    })
  } catch (error) {
    logger.error(`Failed to present temporary announcement: ${error}`)
    return getPresentationState()
  }
}

/**
 * Presents a Bible passage temporarily (multi-verse)
 */
export function presentTemporaryBiblePassage(
  input: PresentTemporaryBiblePassageInput,
): PresentationState {
  try {
    logger.debug(
      `Presenting temporary Bible passage: ${input.bookCode} ${input.startChapter}:${input.startVerse}-${input.endChapter}:${input.endVerse}`,
    )

    // Reset navigation timestamp when presenting new content
    lastNavigationTimestamp = 0

    // Determine starting verse index (clamp to valid range)
    const startIndex =
      input.currentVerseIndex !== undefined
        ? Math.max(
            0,
            Math.min(input.currentVerseIndex, input.verses.length - 1),
          )
        : 0

    const temporaryContent: TemporaryContent = {
      type: 'bible_passage',
      data: {
        translationId: input.translationId,
        translationAbbreviation: input.translationAbbreviation,
        bookId: input.bookId,
        bookCode: input.bookCode,
        bookName: input.bookName,
        startChapter: input.startChapter,
        startVerse: input.startVerse,
        endChapter: input.endChapter,
        endVerse: input.endVerse,
        verses: input.verses,
        currentVerseIndex: startIndex,
        // Secondary version (optional)
        secondaryTranslationId: input.secondaryTranslationId,
        secondaryTranslationAbbreviation:
          input.secondaryTranslationAbbreviation,
        secondaryBookName: input.secondaryBookName,
        secondaryVerses: input.secondaryVerses,
        nextItemPreview: input.nextItemPreview,
        scheduleId: input.scheduleId,
        scheduleItemIndex: input.scheduleItemIndex,
      },
    }

    return updatePresentationState({
      temporaryContent,
      currentSongSlideId: null,
      isHidden: false,
      isPresenting: true,
    })
  } catch (error) {
    logger.error(`Failed to present temporary Bible passage: ${error}`)
    return getPresentationState()
  }
}

/**
 * Presents versete tineri temporarily
 */
export function presentTemporaryVerseteTineri(
  input: PresentTemporaryVerseteTineriInput,
): PresentationState {
  try {
    logger.debug(
      `Presenting temporary versete tineri: ${input.entries.length} entries`,
    )

    // Reset navigation timestamp when presenting new content
    lastNavigationTimestamp = 0

    if (input.entries.length === 0) {
      logger.warning('Cannot present versete tineri: no entries')
      return getPresentationState()
    }

    // Determine starting entry index (clamp to valid range)
    const startIndex =
      input.currentEntryIndex !== undefined
        ? Math.max(
            0,
            Math.min(input.currentEntryIndex, input.entries.length - 1),
          )
        : 0

    const temporaryContent: TemporaryContent = {
      type: 'versete_tineri',
      data: {
        entries: input.entries,
        currentEntryIndex: startIndex,
        loop: input.loop,
        autoAdvance: input.autoAdvance,
        slideshow: input.slideshow,
        nextItemPreview: input.nextItemPreview,
        scheduleId: input.scheduleId,
        scheduleItemIndex: input.scheduleItemIndex,
        // A topic's verse loop is drawn with the template chosen for it.
        templateId: input.templateId,
      },
    }

    return updatePresentationState({
      temporaryContent,
      currentSongSlideId: null,
      isHidden: false,
      isPresenting: true,
    })
  } catch (error) {
    logger.error(`Failed to present temporary versete tineri: ${error}`)
    return getPresentationState()
  }
}

/**
 * Presents a scene temporarily (shows empty slide, used for OBS scene switching)
 * The client is responsible for switching the OBS scene via the OBS WebSocket.
 */
export function presentTemporaryScene(
  input: PresentTemporarySceneInput,
): PresentationState {
  try {
    logger.debug(`Presenting temporary scene: ${input.obsSceneName}`)

    // Reset navigation timestamp when presenting new content
    lastNavigationTimestamp = 0

    const temporaryContent: TemporaryContent = {
      type: 'scene',
      data: {
        obsSceneName: input.obsSceneName,
        nextItemPreview: input.nextItemPreview,
        scheduleId: input.scheduleId,
        scheduleItemIndex: input.scheduleItemIndex,
      },
    }

    return updatePresentationState({
      temporaryContent,
      currentSongSlideId: null,
      isHidden: false,
      isPresenting: true,
    })
  } catch (error) {
    logger.error(`Failed to present temporary scene: ${error}`)
    return getPresentationState()
  }
}

/**
 * Presents a screen share temporarily
 * Sets the temporary content to screen_share type so displays show the stream
 */
export function presentTemporaryScreenShare(
  input: PresentTemporaryScreenShareInput,
): PresentationState {
  try {
    logger.debug('Presenting temporary screen share')

    const temporaryContent: TemporaryContent = {
      type: 'screen_share',
      data: {
        startedAt: Date.now(),
        scheduleId: input.scheduleId,
        scheduleItemIndex: input.scheduleItemIndex,
      },
    }

    return updatePresentationState({
      temporaryContent,
      currentSongSlideId: null,
      isHidden: false,
      isPresenting: true,
    })
  } catch (error) {
    logger.error(`Failed to present temporary screen share: ${error}`)
    return getPresentationState()
  }
}

/**
 * Refreshes the slides of a presented song when the song is updated.
 * If the specified song is currently being presented via temporaryContent,
 * this function fetches fresh slides from the database and updates the presentation state.
 *
 * @returns The updated presentation state if the song was refreshed, null otherwise
 */
export function refreshPresentedSongSlides(
  songId: number,
): PresentationState | null {
  try {
    const currentState = getPresentationState()

    // Check if a song is being presented via temporaryContent
    if (currentState.temporaryContent?.type !== 'song') {
      return null
    }

    // Check if the presented song is the one that was updated
    if (currentState.temporaryContent.data.songId !== songId) {
      return null
    }

    logger.info(`Refreshing presented song slides for song ${songId}`)

    const db = getDatabase()

    // Fetch the song's keyLine and background override — both are rendered
    // on the projection, so an edit to either must reach the live snapshot.
    const song = db
      .select({
        title: songs.title,
        keyLine: songs.keyLine,
        background: songs.background,
      })
      .from(songs)
      .where(eq(songs.id, songId))
      .get()

    // Chords and per-slide styling are part of what the projection renders,
    // so they come along: an edited song keeps them while it is live.
    // The presenter's chord version, as they last picked it.
    const { presenterUserId } = currentState.temporaryContent.data
    const chordVersionId = presenterUserId
      ? getChordChoice(presenterUserId, songId)
      : null
    const expandedSlides = presentedSongSlides(songId, chordVersionId)
    if (expandedSlides.length === 0) {
      logger.warning(`Song has no slides: ${songId}`)
      return null
    }

    // Keep the current slide index, but clamp to valid range
    const currentSlideIndex = Math.min(
      currentState.temporaryContent.data.currentSlideIndex,
      expandedSlides.length - 1,
    )

    const temporaryContent: TemporaryContent = {
      type: 'song',
      data: {
        ...currentState.temporaryContent.data,
        slides: expandedSlides,
        chordVersionId,
        currentSlideIndex,
        title: song?.title ?? currentState.temporaryContent.data.title,
        ...readSongTitleParts(songId),
        keyLine: song?.keyLine ?? null,
        background: parseSongBackground(song?.background),
      },
    }

    const result = updatePresentationState({ temporaryContent })
    return result
  } catch (error) {
    logger.error(`Failed to refresh presented song slides: ${error}`)
    return null
  }
}
