/** Where a page starts that has no address yet: what to look for is typed there. */
export const GOOGLE = { url: 'https://www.google.com/', title: 'Google' }

/** Google's answer to these words. */
export function googleSearch(words: string): string {
  const url = new URL('/search', GOOGLE.url)
  url.searchParams.set('q', words)
  return url.href
}
