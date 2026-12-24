import {
  canFullscreen,
  enterFullscreen,
  exitFullscreen,
  fullscreenElement,
} from '~/features/shared-screens/viewer/fullscreen'
import { createLogger } from '~/utils/logger'

const logger = createLogger('church-videos:player')

/** An iPhone shows only a video full screen, in its own player. */
type PhoneVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void }

export const canShowFullscreen = (video: HTMLVideoElement | null) =>
  canFullscreen() || !!(video as PhoneVideo | null)?.webkitEnterFullscreen

/** Full screen on or off: the whole player, or on an iPhone its video. */
export async function toggleFullscreen(
  player: HTMLElement | null,
  video: HTMLVideoElement | null,
): Promise<void> {
  try {
    if (fullscreenElement()) return await exitFullscreen()
    if (canFullscreen() && player) return await enterFullscreen(player)
    ;(video as PhoneVideo | null)?.webkitEnterFullscreen?.()
  } catch (error) {
    logger.warn('Full screen refused', error)
  }
}
