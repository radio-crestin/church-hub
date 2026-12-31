/** Google's own, to the letter: a site named www.google.<anything> isn't. */
const GOOGLE = 'https://www.google.com'

/**
 * A page's address as a browser's bar has it. None at Google's first page:
 * nothing was looked for yet.
 */
export function shownAddress(url: string): string {
  const { origin, pathname } = new URL(url)
  if (origin === GOOGLE && pathname === '/') return ''
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '')
}
