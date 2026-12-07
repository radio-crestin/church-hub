/** Where and as whom this device reaches its church's live state. */
export interface LiveTarget {
  serviceUrl: string
  churchId: string
  /** The PC's server token, or a browser's device token. */
  token: string
}

/** The URL of `path` under the church's live routes. */
export function liveUrl(target: LiveTarget, path = ''): string {
  const base = target.serviceUrl.replace(/\/+$/, '')
  return `${base}/live/churches/${encodeURIComponent(target.churchId)}${path}`
}
