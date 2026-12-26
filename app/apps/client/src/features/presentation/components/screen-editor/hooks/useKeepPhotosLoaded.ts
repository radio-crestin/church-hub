import { useEffect, useRef } from 'react'

import { reachedDirectly } from '~/features/background-media/service/reachedDirectly'
import { resolveMediaUrl } from '~/features/background-media/utils/resolveMediaUrl'
import type { ScreenWithConfigs } from '../../../types'

/**
 * Loads the photos behind a design's slides and keeps them while it is
 * edited. Only the chosen slide draws its photo at full size (the strip's
 * pictures are stills), and the browser lets go of one no longer drawn: each
 * change of slide type would load its 10 MB again before showing it.
 *
 * On a phone a photo has a new `blob:` address each time it is drawn (see
 * useMediaUrl), so there is nothing to keep.
 */
export function useKeepPhotosLoaded(screen: ScreenWithConfigs | null) {
  const urls = Object.values(screen?.contentConfigs ?? {}).flatMap((layout) =>
    'background' in layout &&
    layout.background.type === 'image' &&
    layout.background.imageUrl
      ? [layout.background.imageUrl]
      : [],
  )
  // By value: every edit makes a new design, with the same photos.
  const key = JSON.stringify([...new Set(urls)].sort())

  const photosRef = useRef(new Map<string, HTMLImageElement>())

  useEffect(() => {
    if (!reachedDirectly()) return
    const photos = photosRef.current
    const wanted = new Set(JSON.parse(key) as string[])
    for (const url of photos.keys()) if (!wanted.has(url)) photos.delete(url)
    for (const url of wanted) {
      if (photos.has(url)) continue
      const photo = new Image()
      photo.fetchPriority = 'low'
      photo.src = resolveMediaUrl(url)
      photos.set(url, photo)
    }
  }, [key])
}
