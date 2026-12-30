import { plainFetch } from './plainFetch'
import type { DirectLink } from '../types'

/** What the computer says to a page it served: how it has to talk to it. */
export interface Door {
  /** The page's requests cross the network readable: it opens the direct link. */
  needed: boolean
  link: DirectLink | null
}

/** Asks the computer that served this page whether it takes requests as they are. */
export async function askDoor(): Promise<Door> {
  const response = await plainFetch('/api/direct-link', { cache: 'no-store' })
  if (!response.ok) throw new Error(`The computer said ${response.status}`)
  return ((await response.json()) as { data: Door }).data
}
