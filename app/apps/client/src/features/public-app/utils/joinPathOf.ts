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
 * The join link (or the fragment of one) pasted as text, as this web app's
 * own `/join#…` path: a link from any host joins here. Null when it is none.
 */
export function joinPathOf(text: string, base: string): string | null {
  const trimmed = text.trim()
  let hash = trimmed.startsWith('#') ? trimmed : ''
  try {
    hash ||= new URL(trimmed).hash
  } catch {
    return null
  }
  if (hash.length <= 1 || !parseJoinLink(hash)) return null
  return `${base}join#${encodeFragment(hash)}`
}
