import type { TemporaryContent, TopicVerseSource } from '../../types'

/** Who chose the theme of what is shown: a presentation or a Bible topic. */
export type ThemeHolder =
  | { kind: 'schedule'; scheduleId: number; itemIndex: number }
  | { kind: 'topic'; topicId: number; passage: TopicVerseSource['passage'] }

const TOPIC_SLIDESHOW = /^topic:(\d+)$/

/** null: content presented with a theme of its own, kept nowhere. */
export function themeHolderOf(content: TemporaryContent): ThemeHolder | null {
  const { scheduleId, scheduleItemIndex } = content.data as {
    scheduleId?: number
    scheduleItemIndex?: number
  }
  if (scheduleId !== undefined) {
    return { kind: 'schedule', scheduleId, itemIndex: scheduleItemIndex ?? 0 }
  }
  if (content.type === 'bible' && content.data.topic) {
    return { kind: 'topic', ...content.data.topic }
  }
  if (content.type !== 'versete_tineri') return null
  const topicId = content.data.slideshow?.match(TOPIC_SLIDESHOW)?.[1]
  const entry = content.data.entries[content.data.currentEntryIndex]
  if (!topicId || !entry) return null
  return {
    kind: 'topic',
    topicId: Number(topicId),
    passage: {
      book: entry.bookCode,
      chapter: entry.startChapter,
      startVerse: entry.startVerse,
      endVerse: entry.endVerse,
    },
  }
}
