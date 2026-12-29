import { CHORDS_FROM_ELSEWHERE } from './chordsFromElsewhere'
import {
  scheduleUuidOf,
  slideRefOf,
  songUuidOf,
  topicKeyOf,
  translationAbbreviationOf,
  verseRefOf,
} from './localRefs'
import type { LiveRefs, LiveState } from './types'
import type { PresentationState, TemporaryContent } from '../presentation/types'

const TOPIC_SLIDESHOW = /^topic:(\d+)$/

/** Stand-in ids for rows the other devices number themselves. */
const placeholderIds = <T extends object>(items: T[], key: keyof T) =>
  items.map((item, index) => ({ ...item, [key]: -(index + 1) }))

/** The content without this device's own ids, and what they named. */
function portableContent(
  content: TemporaryContent,
  refs: LiveRefs,
): TemporaryContent {
  const data = { ...content.data } as Record<string, unknown>
  if (typeof data.scheduleId === 'number') {
    const uuid = scheduleUuidOf(data.scheduleId)
    if (uuid) refs.scheduleUuid = uuid
    else delete data.scheduleItemIndex
  }
  delete data.scheduleId
  // Each device draws it with its own templates (replacePresentationState).
  delete data.templateId
  // This device's users and chord versions; the chords travel in the slides.
  delete data.presenterUserId
  delete data.chordVersionId

  if (content.type === 'song') {
    const song = content.data
    refs.songUuid = songUuidOf(song.songId) ?? undefined
    data.songId = 0
    data.slides = placeholderIds(song.slides, 'id')
    if (song.chordVersionId) data.chordVersionId = CHORDS_FROM_ELSEWHERE
  }
  if (content.type === 'bible') {
    const bible = content.data
    refs.verse = verseRefOf(bible.verseId) ?? undefined
    Object.assign(data, { verseId: 0, translationId: 0, bookId: 0 })
    if (bible.topic) {
      refs.topicKey = topicKeyOf(bible.topic.topicId) ?? undefined
      data.topic = { ...bible.topic, topicId: 0 }
    }
  }
  if (content.type === 'bible_passage') {
    const passage = content.data
    const secondary = passage.secondaryTranslationId
    if (secondary) {
      refs.secondaryTranslation =
        translationAbbreviationOf(secondary) ?? undefined
    }
    Object.assign(data, {
      translationId: 0,
      verses: placeholderIds(passage.verses, 'verseId'),
      ...(passage.secondaryVerses && {
        secondaryVerses: placeholderIds(passage.secondaryVerses, 'verseId'),
      }),
    })
    delete data.bookId
    delete data.secondaryTranslationId
  }
  if (content.type === 'versete_tineri') {
    const verses = content.data
    const topicId = verses.slideshow?.match(TOPIC_SLIDESHOW)?.[1]
    if (topicId) {
      refs.topicKey = topicKeyOf(Number(topicId)) ?? undefined
      data.slideshow = 'topic:'
    }
    data.entries = placeholderIds(verses.entries, 'id').map((entry) => {
      const { templateId: _templateId, ...rest } = entry
      return rest
    })
  }
  if (content.type === 'deck_slide') data.itemId = 0
  return {
    ...content,
    data,
    // Its item is a row of this device: found again by its step (fromLiveState).
    ...(content.countdown && {
      countdown: { ...content.countdown, itemId: null },
    }),
  } as unknown as TemporaryContent
}

/**
 * What this device's screens show, portable to the church's other devices:
 * the content as presented (it carries its own words) with its local ids
 * named by sync uuids, Bible abbreviations and topic keys instead.
 */
export function toLiveState(state: PresentationState): LiveState {
  // A web page is open on this computer alone (service/web-pages): the other
  // devices show nothing meanwhile, never the slide before it.
  if (state.temporaryContent?.type === 'web_page') {
    return toLiveState({
      ...state,
      isHidden: true,
      temporaryContent: null,
      currentSongSlideId: null,
    })
  }
  const refs: LiveRefs = {}
  const slideRef = (id: number | null) => (id ? slideRefOf(id) : null)
  return {
    v: 1,
    isPresenting: state.isPresenting,
    isHidden: state.isHidden,
    temporaryContent: state.temporaryContent
      ? portableContent(state.temporaryContent, refs)
      : null,
    slideHighlights: state.slideHighlights,
    currentSongSlide: slideRef(state.currentSongSlideId),
    lastSongSlide: slideRef(state.lastSongSlideId),
    refs: JSON.parse(JSON.stringify(refs)) as LiveRefs,
  }
}
