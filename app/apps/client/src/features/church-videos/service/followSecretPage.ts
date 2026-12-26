import { followEvents } from './followEvents'
import type { ListedVideo } from '../types'

/** What the secret page shows. */
export interface SecretPageContent {
  church: string | null
  /** Newest first. */
  videos: ListedVideo[]
  /** Older ones follow (fetchOlderVideos). */
  hasOlder: boolean
}

interface FollowSecretPage {
  /** Called with each change, from the content before it. */
  onChange: (
    change: (content: SecretPageContent | null) => SecretPageContent | null,
  ) => void
  onOffline: () => void
  /** The link is wrong, was replaced or turned off. */
  onGone: () => void
}

/** A new or changed video in its place; one older than those shown comes with them. */
function withVideo(
  content: SecretPageContent,
  video: ListedVideo,
): SecretPageContent {
  const last = content.videos.at(-1)
  if (content.hasOlder && last && video.startedAt < last.startedAt)
    return content
  const others = content.videos.filter(({ id }) => id !== video.id)
  return {
    ...content,
    videos: [video, ...others].sort((a, b) => b.startedAt - a.startedAt),
  }
}

/** The newest videos as they are now, over the older ones already shown. */
function withNewest(
  content: SecretPageContent | null,
  newest: SecretPageContent,
): SecretPageContent {
  const last = newest.videos.at(-1)
  if (!content || !newest.hasOlder || !last) return newest
  const older = content.videos.filter(
    (video) => video.startedAt < last.startedAt,
  )
  if (older.length === 0) return newest
  return {
    ...newest,
    videos: [...newest.videos, ...older],
    hasOlder: content.hasOlder,
  }
}

const withToken = (token: string) => ({ Authorization: `Bearer ${token}` })

/** The secret page's next videos, before the last one it shows. */
export async function fetchOlderVideos(
  service: string,
  token: string,
  before: number,
): Promise<Pick<SecretPageContent, 'videos' | 'hasOlder'>> {
  const response = await fetch(
    `${service}/video-page/videos?before=${before}`,
    {
      headers: withToken(token),
      cache: 'no-store',
    },
  )
  if (!response.ok) throw new Error(`The service answered ${response.status}`)
  return response.json()
}

/**
 * The newest videos of the church whose secret link this is, then each new,
 * changed or removed one as the hub pushes it. The token goes in a header,
 * so it stays out of the addresses servers log.
 */
export function followSecretPage(
  service: string,
  token: string,
  { onChange, onOffline, onGone }: FollowSecretPage,
): () => void {
  return followEvents({
    url: `${service}/video-page/events`,
    headers: withToken(token),
    onEvent: (event, data) => {
      if (event === 'videos')
        onChange((content) => withNewest(content, data as SecretPageContent))
      if (event === 'video') {
        const video = data as ListedVideo
        onChange((content) => content && withVideo(content, video))
      }
      if (event === 'removed') {
        const { id } = data as { id: string }
        onChange(
          (content) =>
            content && {
              ...content,
              videos: content.videos.filter((video) => video.id !== id),
            },
        )
      }
    },
    onDown: onOffline,
    onGone,
  })
}
