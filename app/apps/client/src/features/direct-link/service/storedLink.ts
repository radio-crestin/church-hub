import { toDirectLink } from './directLinkParams'
import type { DirectLink } from '../types'

/**
 * How the phone app calls the computer it is connected to directly, and the
 * certificate it knows it by: from its code, or what the computer said the
 * first time after it was updated. Once kept, the phone never talks to that
 * computer in the open again (phoneFetch).
 */
const STORAGE_KEY = 'church-hub-direct-link'

export function getStoredLink(): DirectLink | null {
  try {
    return toDirectLink(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return null
  }
}

/** Keeps the link of the computer the phone connects to; null: none known. */
export function storeLink(link: DirectLink | null): void {
  if (link) localStorage.setItem(STORAGE_KEY, JSON.stringify(link))
  else localStorage.removeItem(STORAGE_KEY)
}
