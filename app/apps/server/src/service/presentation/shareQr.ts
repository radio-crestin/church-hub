/**
 * The live link each screen shows as a full-screen QR code instead of its
 * content, by screen id (service/shared-screens/showShareQr). Kept on this PC
 * only, for this run: a restart shows every screen's content again.
 */
const shownLinks = new Map<number, string>()

/** Every screen showing a QR code, with the link it encodes. */
export function getShareQr(): Record<string, string> {
  return Object.fromEntries(shownLinks)
}

export function shareQrScreenIds(): number[] {
  return [...shownLinks.keys()]
}

/**
 * Shows `url` as a QR code on the screen, or its content again (null).
 * True when that changed what the screen shows.
 */
export function setShareQr(screenId: number, url: string | null): boolean {
  if ((shownLinks.get(screenId) ?? null) === url) return false
  if (url === null) shownLinks.delete(screenId)
  else shownLinks.set(screenId, url)
  return true
}
