import { SyncError } from '../sync/SyncError'
import { SHOWN_AT_ONCE } from './constants'
import type { ListedVideo, ListedVideos } from './types'
import { videosThatFit } from './videosThatFit'

/** `?before=<startedAt>`: the last video a page has; without it, the newest are asked for. */
export function readBefore(value: string | undefined): number | undefined {
  if (value === undefined) return undefined
  const before = Number(value)
  if (Number.isSafeInteger(before) && before > 0) return before
  throw new SyncError(400, 'invalid_request', 'before must be epoch milliseconds')
}

/** The newest videos of a church's list, or the next ones before a time: never the whole list at once. */
export function videosBefore(list: ListedVideo[], before = Number.POSITIVE_INFINITY): ListedVideos {
  const older = list.filter(({ startedAt }) => startedAt < before)
  const videos = videosThatFit(older, SHOWN_AT_ONCE)
  return { videos, hasOlder: videos.length < older.length }
}
