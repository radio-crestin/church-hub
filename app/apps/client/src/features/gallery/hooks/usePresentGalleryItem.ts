import type { BackgroundMedia } from '~/features/background-media/service/types'
import { usePresentGalleryMedia } from '~/features/presentation/hooks/usePresentationControls'
import { useLiveGalleryMediaId } from './useLiveGalleryMediaId'
import type { GalleryPresentState } from '../types'

/**
 * Puts a gallery file full screen on the displays, and tells where each file
 * is on its way there.
 */
export function usePresentGalleryItem() {
  const { mutate, isPending, variables } = usePresentGalleryMedia()
  const liveMediaId = useLiveGalleryMediaId()

  const present = (media: BackgroundMedia) =>
    mutate({ kind: media.kind, mediaId: media.id })

  const stateOf = (id: string): GalleryPresentState => {
    if (isPending && variables.mediaId === id) return 'pending'
    return id === liveMediaId ? 'live' : 'idle'
  }

  return { present, stateOf }
}
