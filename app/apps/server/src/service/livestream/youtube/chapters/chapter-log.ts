import {
  addPresentedItem,
  type ChapterEntry,
  MIN_CHAPTER_MS,
} from './add-presented-item'
import { buildDescription, type DescriptionLists } from './build-description'
import { toPresentedItem } from './presented-item'
import { withoutListedItems } from './without-listed-items'
import { createLogger } from '../../../../utils/logger'
import { onPresentationStateBroadcast } from '../../../../websocket'
import { readSwitchedOff } from '../../../automations/gate/switchedOff'
import { YOUTUBE_TEXT } from '../../../automations/providers/youtubeTextKey'
import { getPresentationState } from '../../../presentation/presentation-state'
import type { PresentationState } from '../../../presentation/types'
import type { YouTubeConfig } from '../../types'
import { youtubeApiFetch } from '../client'

const logger = createLogger('youtube-chapters')

/**
 * The fewest ms between two description updates: each videos.update costs 50
 * of the channel's 10 000 daily quota units.
 */
const UPDATE_GAP_MS = 60_000

/** The video snippet fields videos.update would otherwise clear. */
interface VideoSnippet {
  title: string
  description: string
  categoryId?: string
  tags?: string[]
  defaultLanguage?: string
  defaultAudioLanguage?: string
}

/** The YouTube settings that say what the description lists. */
type ListedInDescription = Pick<
  YouTubeConfig,
  'descriptionVerses' | 'descriptionSongs' | 'timelineVerses' | 'timelineSongs'
>

interface Session {
  broadcastId: string
  startedAt: number
  snippet: VideoSnippet
  lists: DescriptionLists
  log: ChapterEntry[]
  published: string
  lastUpdateAt: number
  timer: ReturnType<typeof setTimeout> | null
  unsubscribe: () => void
}

let session: Session | null = null

function record(state: PresentationState) {
  const item = toPresentedItem(state)
  if (!session || !item) return
  addPresentedItem(session.log, item, Date.now())
  scheduleUpdate()
}

/** Writes what was shown so far, unless the Automations page holds it back now. */
async function publish(current: Session) {
  if (readSwitchedOff().has(YOUTUBE_TEXT)) return
  const description = buildDescription(
    current.snippet.description,
    current.snippet.title,
    current.log,
    current.lists,
    current.startedAt,
    Date.now(),
  )
  if (description === current.published) return
  current.lastUpdateAt = Date.now()
  await youtubeApiFetch(
    'videos',
    { part: 'snippet' },
    {
      method: 'PUT',
      body: JSON.stringify({
        id: current.broadcastId,
        snippet: { ...current.snippet, description },
      }),
    },
  )
  current.published = description
  logger.info(
    `Description of ${current.broadcastId}: ${current.log.length} item(s) shown`,
  )
}

function publishLogged(current: Session) {
  return publish(current).catch((error) =>
    logger.error(
      `Updating the description failed: ${error instanceof Error ? error.message : error}`,
    ),
  )
}

/** Updates the description once the item on screen has lasted a chapter's length, at most once per UPDATE_GAP_MS. */
function scheduleUpdate() {
  const current = session
  if (!current || current.timer) return
  const wait = Math.max(
    current.lastUpdateAt + UPDATE_GAP_MS - Date.now(),
    MIN_CHAPTER_MS,
  )
  current.timer = setTimeout(() => {
    current.timer = null
    void publishLogged(current)
  }, wait)
}

/**
 * Starts logging the songs and verses shown during the broadcast, from
 * `startedAt` (the stream's 0:00): its description gets those the settings
 * list, in its timeline and as full texts. What an earlier stream listed in a
 * description copied from its broadcast is left out.
 */
export async function startChapterLog(
  broadcastId: string,
  startedAt: number,
  config: ListedInDescription,
): Promise<void> {
  await stopChapterLog()
  const lists: DescriptionLists = {
    timeline: { songs: config.timelineSongs, verses: config.timelineVerses },
    texts: { songs: config.descriptionSongs, verses: config.descriptionVerses },
  }
  if (!Object.values(lists).some(({ songs, verses }) => songs || verses)) return
  const video = await youtubeApiFetch<{ items?: { snippet?: VideoSnippet }[] }>(
    'videos',
    { part: 'snippet', id: broadcastId },
  )
  const found = video.items?.[0]?.snippet
  if (!found) throw new Error(`Video ${broadcastId} not found`)
  const { title, description, categoryId, tags } = found
  const snippet: VideoSnippet = {
    title,
    description: withoutListedItems(description ?? ''),
    categoryId,
    tags,
    defaultLanguage: found.defaultLanguage,
    defaultAudioLanguage: found.defaultAudioLanguage,
  }
  session = {
    broadcastId,
    startedAt,
    snippet,
    lists,
    log: [],
    published: description ?? '',
    lastUpdateAt: 0,
    timer: null,
    unsubscribe: onPresentationStateBroadcast(record),
  }
  logger.info(`Logging chapters for ${broadcastId}`)
  // What is on screen as the stream starts is its first chapter.
  const item = toPresentedItem(getPresentationState())
  if (item) addPresentedItem(session.log, item, startedAt)
}

/** Stops the log and writes the final description. */
export async function stopChapterLog(): Promise<void> {
  const current = session
  if (!current) return
  session = null
  current.unsubscribe()
  if (current.timer) clearTimeout(current.timer)
  await publishLogged(current)
}
