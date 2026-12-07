import { CURRENT_BACKEND_URL } from './currentBackendUrl'

/** A church found by name or city: only what its public page shows. */
export interface FoundChurch {
  name: string
  city: string
  /** ISO 3166-1 alpha-2. */
  country: string
  slug: string
}

/** Churches with a page whose name or city holds the query's words (at most 10). */
export async function searchPublicChurches(
  query: string,
): Promise<FoundChurch[]> {
  const url = new URL(`${CURRENT_BACKEND_URL}/sync/public/churches`)
  url.searchParams.set('query', query)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`status_${response.status}`)
  return ((await response.json()) as { churches: FoundChurch[] }).churches
}
