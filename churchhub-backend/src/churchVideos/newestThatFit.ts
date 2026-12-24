import { MAX_LIST_LENGTH, MAX_VIDEOS } from './constants'
import type { ListedVideo } from './types'

/** The videos, newest first, as many as a church's list holds. */
export function newestThatFit(videos: ListedVideo[]): ListedVideo[] {
  let length = 0
  const newest = [...videos].sort((a, b) => b.startedAt - a.startedAt).slice(0, MAX_VIDEOS)
  const past = newest.findIndex((video) => (length += JSON.stringify(video).length) > MAX_LIST_LENGTH)
  return past === -1 ? newest : newest.slice(0, past)
}
