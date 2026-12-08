import { readSharedScreens } from './sharedScreenStore'
import { sharedScreenUrl } from './sharedScreenUrl'
import { broadcastPresentationState } from '../../websocket'
import {
  setShareQr,
  shareQrScreenIds,
  updatePresentationState,
} from '../presentation'

/** A screen's newest link that still works, or null. */
async function newestLinkUrl(screenId: number): Promise<string | null> {
  const newest = readSharedScreens()
    .filter((share) => share.screenId === screenId)
    .sort((a, b) => b.createdAt - a.createdAt)[0]
  return newest ? sharedScreenUrl(newest) : null
}

/** Every screen sees what it shows now, the QR codes too. */
function sendToScreens() {
  broadcastPresentationState(updatePresentationState({}))
}

/**
 * Shows the screen's newest live link as a full-screen QR code instead of
 * its content, or its content again. The link shown, or null when hidden;
 * undefined when the screen has no link to show.
 */
export async function showShareQr(
  screenId: number,
  shown: boolean,
): Promise<string | null | undefined> {
  const url = shown ? await newestLinkUrl(screenId) : null
  if (shown && url === null) return undefined
  if (setShareQr(screenId, url)) sendToScreens()
  return url
}

/**
 * Keeps each QR code on its screen's newest link: a link made since shows
 * instead, and a screen whose links were all revoked or expired shows its
 * content again.
 */
export async function refreshShareQr(): Promise<void> {
  let changed = false
  for (const screenId of shareQrScreenIds()) {
    changed = setShareQr(screenId, await newestLinkUrl(screenId)) || changed
  }
  if (changed) sendToScreens()
}
