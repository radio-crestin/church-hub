import {
  bookIdOf,
  scheduleIdOf,
  slideIdOf,
  songIdOf,
  topicIdOf,
  translationIdOf,
  verseIdOf,
} from './localRefs'
import type { LiveRefs, LiveState } from './types'
import { presentedSongSlides } from '../presentation/presentedSongSlides'
import type { ReplacedPresentationState } from '../presentation/replacePresentationState'
import type { TemporaryContent } from '../presentation/types'
import { countdownOver } from '../schedule-automation/countdownOver'

/** The song's slides with this device's ids, when it has the same song. */
function localSlides(
  songId: number,
  slides: { id: number }[],
): { id: number }[] {
  const own = songId ? presentedSongSlides(songId) : []
  if (own.length !== slides.length) return slides
  return slides.map((slide, index) => ({
    ...slide,
    id: own[index]?.id ?? slide.id,
  }))
}

/** The content with this device's own ids, found from what `refs` names. */
function localContent(
  content: TemporaryContent,
  refs: LiveRefs,
): TemporaryContent {
  const data = { ...content.data } as Record<string, unknown>
  const scheduleId = refs.scheduleUuid ? scheduleIdOf(refs.scheduleUuid) : null
  if (scheduleId) data.scheduleId = scheduleId
  else delete data.scheduleItemIndex
  const topicId = refs.topicKey ? topicIdOf(refs.topicKey) : null

  if (content.type === 'song') {
    const songId = refs.songUuid ? (songIdOf(refs.songUuid) ?? 0) : 0
    data.songId = songId
    data.slides = localSlides(songId, content.data.slides)
  }
  if (content.type === 'bible') {
    const translationId = translationIdOf(content.data.translationAbbreviation)
    Object.assign(data, {
      translationId: translationId ?? 0,
      bookId: translationId
        ? (bookIdOf(translationId, content.data.bookCode) ?? 0)
        : 0,
      verseId: refs.verse ? (verseIdOf(refs.verse) ?? 0) : 0,
    })
    if (content.data.topic) {
      if (topicId) data.topic = { ...content.data.topic, topicId }
      else delete data.topic
    }
  }
  if (content.type === 'bible_passage') {
    const translationId = translationIdOf(content.data.translationAbbreviation)
    const secondaryId = refs.secondaryTranslation
      ? translationIdOf(refs.secondaryTranslation)
      : null
    data.translationId = translationId ?? 0
    const bookId = translationId
      ? bookIdOf(translationId, content.data.bookCode)
      : null
    if (bookId) data.bookId = bookId
    if (secondaryId) data.secondaryTranslationId = secondaryId
  }
  if (content.type === 'versete_tineri' && data.slideshow === 'topic:') {
    data.slideshow = topicId ? `topic:${topicId}` : undefined
  }
  const stepIndex = data.scheduleItemIndex as number | undefined
  const over =
    content.countdown && scheduleId && stepIndex !== undefined
      ? countdownOver(scheduleId, stepIndex)
      : null
  return {
    ...content,
    data,
    ...(content.countdown && {
      countdown: { ...content.countdown, itemId: over?.item.id ?? null },
    }),
  } as unknown as TemporaryContent
}

/**
 * Another device's live state as this device's presentation state: the
 * same content, its ids this device's own (none where it lacks the row:
 * the content still shows, it carries its words).
 */
export function fromLiveState(live: LiveState): ReplacedPresentationState {
  const slideId = (ref: LiveState['currentSongSlide']) =>
    ref ? slideIdOf(ref) : null
  return {
    isPresenting: live.isPresenting,
    isHidden: live.isHidden,
    temporaryContent: live.temporaryContent
      ? localContent(live.temporaryContent, live.refs ?? {})
      : null,
    slideHighlights: live.slideHighlights ?? [],
    currentSongSlideId: slideId(live.currentSongSlide),
    lastSongSlideId: slideId(live.lastSongSlide),
  }
}
