/** GitHub allows 60 unauthenticated calls an hour per address: ask once. */
const CACHE_MS = 60 * 60 * 1000

interface Cached<T> {
  savedAt: number
  value: T
}

function read<T>(key: string): T | null {
  try {
    const cached: Cached<T> | null = JSON.parse(
      localStorage.getItem(key) ?? 'null',
    )
    return cached && Date.now() - cached.savedAt < CACHE_MS
      ? cached.value
      : null
  } catch {
    return null
  }
}

function write<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), value }))
  } catch {
    // Private mode: the next visit asks again.
  }
}

/**
 * A GitHub answer, kept an hour in localStorage. A failure is kept too (as
 * `fallback`), so GitHub is asked at most once an hour either way.
 */
export async function cachedFetch<T>(
  key: string,
  load: () => Promise<T>,
  fallback: T,
): Promise<T> {
  const cached = read<T>(key)
  if (cached) return cached
  const value = await load().catch((error: unknown) => {
    // biome-ignore lint/suspicious/noConsole: the one place a visitor's console helps
    console.warn(`Church Hub: could not ask GitHub (${key})`, error)
    return fallback
  })
  write(key, value)
  return value
}
