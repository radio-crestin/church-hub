import { joinPathSlug } from './joinPathSlug'
import { parseJoinLink } from '../service/parseJoinLink'

/** The fragment's parameters, each one encoded again. */
function encodeFragment(hash: string): string {
  return [...new URLSearchParams(hash.slice(1))]
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    )
    .join('&')
}

/**
 * The join link (or the fragment of a long one) pasted as text, as this
 * web app's own path: `join#…`, or `<slug>/join#…` for a short link, so a
 * link from any host joins here. Null when it is none. The slug passed
 * joinPathSlug's pattern; the fragment's parameters are encoded again.
 */
export function joinPathOf(text: string, base: string): string | null {
  const trimmed = text.trim()
  let hash = trimmed.startsWith('#') ? trimmed : ''
  let slug: string | null = null
  try {
    if (!hash) {
      const url = new URL(trimmed)
      hash = url.hash
      slug = joinPathSlug(url.pathname) ?? null
    }
  } catch {
    return null
  }
  if (hash.length <= 1 || !parseJoinLink(hash, slug)) return null
  const fragment = encodeFragment(hash)
  return slug ? `${base}${slug}/join#${fragment}` : `${base}join#${fragment}`
}
