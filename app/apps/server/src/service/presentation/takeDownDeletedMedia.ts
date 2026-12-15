import {
  clearTemporaryContent,
  getPresentationState,
} from './presentation-state'
import { broadcastPresentationState } from '../../websocket'

/**
 * Takes a gallery file off the displays once it is deleted while they show
 * it: the presentation state pointed at a file gone, so each window showed
 * either the picture it had loaded or "unavailable", depending on whether
 * it asked for the file again. Cleared, every screen and the preview show
 * the same nothing.
 */
export function takeDownDeletedMedia(id: string): void {
  const live = getPresentationState().temporaryContent
  const showsIt =
    (live?.type === 'image' || live?.type === 'video') &&
    live.data.mediaId === id
  if (showsIt) broadcastPresentationState(clearTemporaryContent())
}
