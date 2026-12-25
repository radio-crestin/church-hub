import type { ListedVideo } from './types'

const sizeOf = (video: ListedVideo) => new TextEncoder().encode(JSON.stringify(video)).length

/** The first of `videos`, as many as fit both limits. */
export function videosThatFit(videos: ListedVideo[], most: { count: number; bytes: number }): ListedVideo[] {
  let size = 0
  const first = videos.slice(0, most.count)
  const past = first.findIndex((video) => (size += sizeOf(video)) > most.bytes)
  return past === -1 ? first : first.slice(0, past)
}
