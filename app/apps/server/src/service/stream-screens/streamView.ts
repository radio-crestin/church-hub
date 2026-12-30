import type { PresentationState, TemporaryContent } from '../presentation/types'

type Kind = TemporaryContent['type']
type Fields = Record<string, unknown>

/** A list a content steps through: where it is in it, and the words of a step. */
interface Steps {
  list: string
  at: string
  words: string[]
}

/**
 * All a screen draws of each kind of content, and so all that leaves with no
 * encryption: a field added later stays in until it is named here. Speaker
 * notes, the program it is of, who presents it and what comes next never do.
 */
const SHOWN: Record<Kind, { fields: string[]; steps?: Steps[] }> = {
  song: {
    fields: [
      'songId',
      'title',
      'displayTitle',
      'titleNumber',
      'keyLine',
      'background',
      'currentSlideIndex',
      'templateId',
    ],
    steps: [
      { list: 'slides', at: 'currentSlideIndex', words: ['content', 'chords'] },
    ],
  },
  bible: {
    fields: [
      'verseId',
      'reference',
      'text',
      'translationAbbreviation',
      'translationId',
      'bookId',
      'bookCode',
      'bookName',
      'chapter',
      'currentVerseIndex',
      'secondaryText',
      'secondaryBookName',
      'secondaryTranslationAbbreviation',
      'templateId',
    ],
  },
  bible_passage: {
    fields: [
      'translationId',
      'translationAbbreviation',
      'bookId',
      'bookCode',
      'bookName',
      'startChapter',
      'startVerse',
      'endChapter',
      'endVerse',
      'currentVerseIndex',
      'secondaryTranslationId',
      'secondaryTranslationAbbreviation',
      'secondaryBookName',
      'templateId',
    ],
    steps: [
      { list: 'verses', at: 'currentVerseIndex', words: ['text'] },
      { list: 'secondaryVerses', at: 'currentVerseIndex', words: ['text'] },
    ],
  },
  versete_tineri: {
    fields: ['currentEntryIndex', 'templateId'],
    steps: [
      {
        list: 'entries',
        at: 'currentEntryIndex',
        words: ['text', 'personName', 'reference', 'bookCode', 'bookName'],
      },
    ],
  },
  announcement: { fields: ['content', 'templateId'] },
  scene: { fields: ['obsSceneName', 'templateId'] },
  screen_share: { fields: ['startedAt', 'templateId'] },
  // Its picture alone: whose program it is of, and its name, never leave.
  web_page: { fields: ['pageId', 'startedAt', 'templateId'] },
  video: { fields: ['mediaId', 'url', 'loop', 'startedAt'] },
  image: { fields: ['mediaId', 'url'] },
  deck_slide: {
    fields: [
      'itemId',
      'width',
      'height',
      'slide',
      'slideIndex',
      'slideCount',
      'buildIndex',
      'templateId',
    ],
  },
}

/** What of a Slides item's slide is drawn: all but what its speaker reads. */
const SLIDE_FIELDS = [
  'id',
  'kind',
  'background',
  'transition',
  'advanceAfterMs',
  'elements',
  'animationOrder',
]

const pick = (from: Fields, fields: string[]): Fields =>
  Object.fromEntries(
    fields
      .filter((field) => field in from)
      .map((field) => [field, from[field]]),
  )

/** The steps, with only the words of the one on screen (and the next one's). */
function onlyShownWords(
  steps: Fields[],
  at: number,
  words: string[],
  showsNext: boolean,
): Fields[] {
  return steps.map((step, index) => {
    if (index === at || (showsNext && index === at + 1)) return step
    const blanked = { ...step }
    for (const word of words) {
      if (word in blanked) {
        blanked[word] = typeof blanked[word] === 'string' ? '' : null
      }
    }
    return blanked
  })
}

function shownContent(
  content: TemporaryContent,
  showsNext: boolean,
): TemporaryContent | null {
  const all = content.data as unknown as Fields
  const shown = SHOWN[content.type]
  // A kind this list doesn't know stays in.
  if (!shown) return null
  const data = pick(all, shown.fields)
  for (const { list, at, words } of shown.steps ?? []) {
    const steps = all[list]
    if (!Array.isArray(steps)) continue
    data[list] = onlyShownWords(steps, Number(all[at] ?? 0), words, showsNext)
  }
  if (showsNext && all.nextItemPreview) {
    data.nextItemPreview = all.nextItemPreview
  }
  if (content.type === 'deck_slide') {
    data.slide = pick(data.slide as Fields, SLIDE_FIELDS)
  }
  return {
    type: content.type,
    data,
    ...(content.countdown && { countdown: content.countdown }),
  } as unknown as TemporaryContent
}

/**
 * The presentation as the livestream shows it: the words up now with their
 * look, and nothing of what comes next, unless a livestream screen shows the
 * next slide (`showsNext`). Nothing at all while the operator hides it.
 */
export function streamView(
  state: PresentationState,
  { screenIds, showsNext }: { screenIds: number[]; showsNext: boolean },
): PresentationState {
  const isShown = state.isPresenting && !state.isHidden
  return {
    currentSongSlideId: null,
    lastSongSlideId: null,
    isPresenting: state.isPresenting,
    isHidden: state.isHidden,
    updatedAt: state.updatedAt,
    shareQr: Object.fromEntries(
      Object.entries(state.shareQr ?? {}).filter(([id]) =>
        screenIds.includes(Number(id)),
      ),
    ),
    temporaryContent:
      isShown && state.temporaryContent
        ? shownContent(state.temporaryContent, showsNext)
        : null,
    slideHighlights: isShown ? state.slideHighlights : [],
  }
}
