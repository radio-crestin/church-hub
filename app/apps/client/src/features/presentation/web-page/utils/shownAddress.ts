/** Google's first page: nothing was looked for yet. */
const IS_GOOGLE = /^www\.google\.[a-z.]+$/

/** A page's address as a browser's bar has it: none where one is still to be typed. */
export function shownAddress(url: string): string {
  const { hostname, pathname } = new URL(url)
  if (IS_GOOGLE.test(hostname) && pathname === '/') return ''
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '')
}
