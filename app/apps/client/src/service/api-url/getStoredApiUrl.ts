import { toSafeHttpUrl } from '~/utils/toSafeHttpUrl'

export const API_URL_STORAGE_KEY = 'church-hub-api-url'

/** `url` as an http(s) base URL without a trailing slash, or null. */
export function toSafeBaseUrl(url: string): string | null {
  return toSafeHttpUrl(url)?.replace(/\/+$/, '') ?? null
}

/**
 * Gets the stored API URL from localStorage
 * Returns null if no URL is configured, or if the stored value is not an
 * http(s) URL (it is loaded into media elements and fetched).
 */
export function getStoredApiUrl(): string | null {
  if (typeof window === 'undefined') return null

  try {
    const storedUrl = localStorage.getItem(API_URL_STORAGE_KEY)
    return storedUrl ? toSafeBaseUrl(storedUrl) : null
  } catch {
    return null
  }
}
