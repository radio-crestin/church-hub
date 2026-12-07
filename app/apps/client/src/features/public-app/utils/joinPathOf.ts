import { parseJoinLink } from '../service/parseJoinLink'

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
  return hash.length > 1 && parseJoinLink(hash) ? `${base}join${hash}` : null
}
