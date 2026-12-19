import { isPageInView } from './isPageInView'

/**
 * The rooms whose conversation is on screen (the Messages page, the control
 * room's panel): while the page is in view they count as read, and bring
 * no notification.
 */
const shown = new Map<number, number>()

/** A conversation of `roomId` is on screen until the returned call. */
export function showRoom(roomId: number): () => void {
  shown.set(roomId, (shown.get(roomId) ?? 0) + 1)
  return () => {
    const left = (shown.get(roomId) ?? 1) - 1
    if (left > 0) shown.set(roomId, left)
    else shown.delete(roomId)
  }
}

/** Whether someone is looking at `roomId` here now. */
export const isRoomOnScreen = (roomId: number) =>
  shown.has(roomId) && isPageInView()
