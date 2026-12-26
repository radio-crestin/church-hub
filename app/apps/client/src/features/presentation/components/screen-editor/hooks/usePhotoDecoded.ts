import { useEffect, useState } from 'react'

import { reachedDirectly } from '~/features/background-media/service/reachedDirectly'
import { resolveMediaUrl } from '~/features/background-media/utils/resolveMediaUrl'
import type { ScreenBackgroundConfig } from '../../../types'

/**
 * Whether a background can be drawn at full size without holding the page:
 * false while its photo is decoded away from it, which takes some 150 ms for
 * a 4K one. Anything but a photo is ready at once, and so is one that can't
 * be decoded or was fetched for a phone (a `blob:` address of its own, see
 * useMediaUrl).
 */
export function usePhotoDecoded(
  background: ScreenBackgroundConfig | undefined,
): boolean {
  const url = background?.type === 'image' ? background.imageUrl : undefined
  const src = url && reachedDirectly() ? resolveMediaUrl(url) : null
  const [decoded, setDecoded] = useState<string | null>(null)

  useEffect(() => {
    if (!src) return
    let current = true
    const show = () => {
      if (current) setDecoded(src)
    }
    const photo = new Image()
    photo.src = src
    photo.decode().then(show, show)
    return () => {
      current = false
    }
  }, [src])

  return !src || decoded === src
}
