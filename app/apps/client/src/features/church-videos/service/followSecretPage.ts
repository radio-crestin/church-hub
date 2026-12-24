import { followEvents } from './followEvents'
import type { ListedVideo } from '../types'

/** What the secret page shows. */
export interface SecretPageContent {
  church: string | null
  /** Newest first. */
  videos: ListedVideo[]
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

/** The videos with a new or changed one in its place, newest first. */
const withVideo = (videos: ListedVideo[], video: ListedVideo) =>
  [video, ...videos.filter(({ id }) => id !== video.id)].sort(
    (a, b) => b.startedAt - a.startedAt,
  )

/**
 * All the videos of the church whose secret link this is, then each new,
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
    headers: { Authorization: `Bearer ${token}` },
    onEvent: (event, data) => {
      if (event === 'videos') onChange(() => data as SecretPageContent)
      if (event === 'video') {
        const video = data as ListedVideo
        onChange(
          (content) =>
            content && { ...content, videos: withVideo(content.videos, video) },
        )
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
