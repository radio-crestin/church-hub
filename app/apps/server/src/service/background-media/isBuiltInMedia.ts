import { DEFAULT_BACKGROUND_MEDIA } from './constants'

/**
 * A gallery file every Church Hub app ships (DEFAULT_BACKGROUND_MEDIA):
 * never uploaded to the church's storage, which only remembers when it is
 * deleted from the gallery.
 */
export const isBuiltInMedia = (id: string): boolean =>
  DEFAULT_BACKGROUND_MEDIA.some((media) => media.id === id)
