import { isMobile, isTauri } from '~/config'
import { savingText } from '~/features/app-runtime/service/unsavedText'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'
import { phoneFetch } from './phoneFetch'

/**
 * fetch for the Church Hub server. The phone app uses Tauri's HTTP client
 * (iOS WKWebView blocks plain-http fetches) unless its WebRTC tunnel is open,
 * which carries window.fetch; everywhere else window.fetch, which the
 * desktop app's webview shares its cookies with. Chosen at each call, so the
 * tunnel can take over after start-up. What it sent is saved text once the
 * server took it.
 */
export async function apiFetch(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  const isPhoneApp = isTauri() && isMobile()
  const noteSaved = savingText(input, init?.body)
  const response =
    isPhoneApp && !isTunnelOpen()
      ? await phoneFetch(input, init)
      : await window.fetch(input, init)
  if (response.ok) noteSaved()
  return response
}
