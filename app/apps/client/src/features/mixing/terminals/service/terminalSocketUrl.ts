import { getApiUrl, getWsUrl } from '~/config'

/** The terminal socket's address, next to /ws: `…/ws/terminal?ticket=&cols=&rows=&from=`. */
export function terminalSocketUrl(query: URLSearchParams): string | null {
  const base = getWsUrl() ?? getApiUrl()?.replace(/^http/, 'ws') ?? null
  return base && `${base}/ws/terminal?${query}`
}
