import { getApiUrl, getWsUrl } from '~/config'

/** A mix's listener socket: JSON `start`, then binary Opus packets. */
export function monitorSocketUrl(
  mixKey: string,
  audioDevice?: string,
): string | null {
  const base = getWsUrl() ?? getApiUrl()?.replace(/^http/, 'ws')
  if (!base) return null
  const query = new URLSearchParams({ mix: mixKey })
  if (audioDevice) query.set('device', audioDevice)
  return `${base}/api/mixing/monitor/stream?${query}`
}
