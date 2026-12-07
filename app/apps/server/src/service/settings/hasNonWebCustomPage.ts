/**
 * Whether a sidebar configuration (the `sidebar_configuration` setting) has
 * a custom page whose URL is not an http or https web page. Such a page
 * (`javascript:`, `data:`, …) would run script in every app that shows the
 * sidebar, so the settings API refuses it. Not a configuration at all is
 * not this check's to refuse.
 */
export function hasNonWebCustomPage(value: string): boolean {
  let items: unknown
  try {
    items = (JSON.parse(value) as { items?: unknown }).items
  } catch {
    return false
  }
  if (!Array.isArray(items)) return false
  return items.some(
    (item: { type?: unknown; url?: unknown }) =>
      item?.type === 'custom' && !isWebPageUrl(item.url),
  )
}

function isWebPageUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false
  try {
    const { protocol } = new URL(url)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}
