/**
 * Whether `url` is a web page a custom page may show or open: http or
 * https only. A `javascript:`, `data:`, `blob:` or `file:` URL saved in the
 * sidebar would run in the app's own origin, so none is ever opened.
 */
export function isWebPageUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

/** Opens a custom page's site in a new tab, if it is a web page. */
export function openWebPageInNewTab(url: string): void {
  if (!isWebPageUrl(url)) return
  window.open(url, '_blank', 'noopener,noreferrer')
}
