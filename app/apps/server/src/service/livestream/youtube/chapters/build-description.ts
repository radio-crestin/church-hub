import { type ChapterEntry, MIN_CHAPTER_MS } from './add-presented-item'
import { type ListedItem, type ListedKinds, listItems } from './list-items'
import { SEPARATOR } from './without-listed-items'

/** YouTube's limit for a description, in UTF-8 bytes. */
const MAX_DESCRIPTION_BYTES = 5000

/** YouTube shows no chapters for fewer. */
const MIN_CHAPTERS = 3

/** What the description lists: the timeline's items and the full texts. */
export interface DescriptionLists {
  timeline: ListedKinds
  texts: ListedKinds
}

/** 0:00, 12:05 or 1:02:05, as YouTube reads chapter times. */
function formatTimestamp(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/**
 * One line per chapter; null when YouTube would show none. The first is at
 * 0:00, or YouTube shows no chapters: the stream's title until an item shows.
 */
function buildTimeline(
  items: ListedItem[],
  streamTitle: string,
  startedAt: number,
): string | null {
  const chapters = items.map(({ at, title }) => ({ ms: at - startedAt, title }))
  const [first] = chapters
  if (first && first.ms < MIN_CHAPTER_MS) first.ms = 0
  else chapters.unshift({ ms: 0, title: streamTitle.replace(/[<>]/g, '') })
  if (chapters.length < MIN_CHAPTERS) return null
  return chapters
    .map(({ ms, title }) => `${formatTimestamp(ms)} ${title}`)
    .join('\n')
}

/**
 * The broadcast's description with what was shown during it: `base`, the
 * timeline, then the full texts, as many as fit in YouTube's 5000 bytes. The
 * entry still on screen counts once it has lasted MIN_CHAPTER_MS.
 */
export function buildDescription(
  base: string,
  streamTitle: string,
  log: ChapterEntry[],
  lists: DescriptionLists,
  startedAt: number,
  now: number,
): string {
  const last = log.at(-1)
  const entries =
    last && now - last.at < MIN_CHAPTER_MS ? log.slice(0, -1) : log
  const timeline = buildTimeline(
    listItems(entries, lists.timeline),
    streamTitle,
    startedAt,
  )
  const texts = listItems(entries, lists.texts).map(
    ({ title, text }) => `${title}\n${text}`,
  )

  let description = [base.trim(), SEPARATOR].filter(Boolean).join('\n\n')
  let isListing = false
  const add = (paragraph: string) => {
    const next = `${description}\n\n${paragraph}`
    if (Buffer.byteLength(next, 'utf8') > MAX_DESCRIPTION_BYTES) return false
    description = next
    isListing = true
    return true
  }
  if (timeline) add(timeline)
  texts.every(add)
  return isListing ? description : base
}
