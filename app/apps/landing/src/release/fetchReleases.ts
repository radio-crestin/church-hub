import type { HubReleases } from './pickDownloads'
import { RELEASES_URL } from '../site'

/** The versions the hub has, newest first, and which one is offered to everyone. */
export async function fetchReleases(): Promise<HubReleases> {
  const url = `${RELEASES_URL}/index.json`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response.json()
}
