import { Video } from 'lucide-react'

import { LiveBadge } from './LiveBadge'
import type { ListedVideo } from '../types'
import { formatClock } from '../utils/videoTimes'

/** A video's picture, with its length, or "Live" while it runs. */
export function VideoThumb({ video }: { video: ListedVideo }) {
  return (
    <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-[10px] bg-selected">
      {video.posterUrl ? (
        <img
          src={video.posterUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : (
        <Video
          size={32}
          strokeWidth={1.5}
          className="text-fg-hint"
          aria-hidden
        />
      )}
      <span className="absolute bottom-2 right-2 flex">
        {video.endedAt === null ? (
          <LiveBadge />
        ) : (
          <span className="rounded-[5px] bg-black/75 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">
            {formatClock((video.endedAt - video.startedAt) / 1000)}
          </span>
        )}
      </span>
    </div>
  )
}
