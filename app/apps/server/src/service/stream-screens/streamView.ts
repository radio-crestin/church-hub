import type { PresentationState, TemporaryContent } from '../presentation/types'

/** What only the operator's pages use: never on a screen. */
const OPERATOR_FIELDS = [
  'nextItemPreview',
  'scheduleId',
  'scheduleItemIndex',
  'topic',
  'slideshow',
  'songUuid',
  'songUpdatedAt',
]

/** The lists a content steps through, with where it is in each. */
const STEPS: Array<{ list: string; at: string; words: string[] }> = [
  { list: 'slides', at: 'currentSlideIndex', words: ['content', 'chords'] },
  { list: 'verses', at: 'currentVerseIndex', words: ['text'] },
  { list: 'secondaryVerses', at: 'currentVerseIndex', words: ['text'] },
  {
    list: 'entries',
    at: 'currentEntryIndex',
    words: ['text', 'personName', 'reference'],
  },
]

type Fields = Record<string, unknown>

/** The same list, with only the words of the step on screen (and the next one's). */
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
): TemporaryContent {
  const data: Fields = { ...(content.data as unknown as Fields) }
  for (const field of OPERATOR_FIELDS) {
    if (field === 'nextItemPreview' && showsNext) continue
    delete data[field]
  }
  for (const { list, at, words } of STEPS) {
    const steps = data[list]
    if (!Array.isArray(steps)) continue
    data[list] = onlyShownWords(steps, Number(data[at] ?? 0), words, showsNext)
  }
  const { presentationBackground: _, ...shown } = content
  return { ...shown, data } as unknown as TemporaryContent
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
  const shown = state.isPresenting && !state.isHidden
  return {
    ...state,
    shareQr: Object.fromEntries(
      Object.entries(state.shareQr ?? {}).filter(([id]) =>
        screenIds.includes(Number(id)),
      ),
    ),
    currentSongSlideId: null,
    lastSongSlideId: null,
    temporaryContent:
      shown && state.temporaryContent
        ? shownContent(state.temporaryContent, showsNext)
        : null,
    slideHighlights: shown ? state.slideHighlights : [],
  }
}
