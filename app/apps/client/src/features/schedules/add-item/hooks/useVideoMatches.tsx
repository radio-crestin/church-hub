import { Film } from 'lucide-react'

import { BackgroundMediaThumbnail } from '~/features/background-media/components/BackgroundMediaThumbnail'
import { useBackgroundMediaList } from '~/features/background-media/hooks/useBackgroundMediaList'
import type { AddItemMatch } from '../types'
import { matchesWords } from '../utils/matchesWords'

/** The gallery's videos with what is typed in their name, to play once. */
export function useVideoMatches(
  typed: string,
  isOffered: boolean,
): AddItemMatch[] {
  const { data: media = [] } = useBackgroundMediaList()
  if (!isOffered) return []
  return media
    .filter(
      ({ kind, name }) => kind === 'video' && matchesWords(typed, name ?? ''),
    )
    .map((video) => ({
      key: `video-${video.id}`,
      icon: Film,
      title: video.name ?? '',
      adds: {
        media: {
          itemType: 'video',
          itemConfig: {
            source: 'file',
            mediaId: video.id,
            loop: false,
            background: false,
          },
        },
      },
      preview: (
        <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
          <BackgroundMediaThumbnail media={video} />
        </div>
      ),
    }))
}
