import { isMobile, isTauri } from '~/config'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'
import { PART_BYTES } from './readMediaParts'

/**
 * The Android app next to the church PC: Tauri hands its page an answer as
 * text, a small piece per round trip, so one reader gets a few MB/s however
 * fast the Wi-Fi is, and several at once get that many times more. An
 * iPhone gets the bytes themselves, and the tunnel sends its own parts.
 */
export function readsBetterInParts(size: number): boolean {
  return (
    size > PART_BYTES &&
    isTauri() &&
    isMobile() &&
    /android/i.test(navigator.userAgent) &&
    !isTunnelOpen()
  )
}
