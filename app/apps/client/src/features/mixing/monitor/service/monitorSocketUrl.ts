import { getApiUrl, getWsUrl } from '~/config'

/** A mix's listener socket: JSON `start`, then binary Opus packets. */
export function monitorSocketUrl(mixKey: string): string | null {
  const base = getWsUrl() ?? getApiUrl()?.replace(/^http/, 'ws')
  if (!base) return null
  return `${base}/api/mixing/monitor/stream?${new URLSearchParams({ mix: mixKey })}`
}
