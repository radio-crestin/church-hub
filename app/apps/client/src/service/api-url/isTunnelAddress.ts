import { WEB_APP_API_ORIGIN } from '~/config'

/**
 * Whether an address is the app's own name for the church's server
 * (`WEB_APP_API_ORIGIN`), which only the tunnel answers: it means nothing
 * outside this window, so it is never shown or shared.
 */
export function isTunnelAddress(url: string): boolean {
  try {
    return new URL(url).hostname === new URL(WEB_APP_API_ORIGIN).hostname
  } catch {
    // Not an address yet: one being typed.
    return false
  }
}
