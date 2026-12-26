import { HUB_URL } from '../../public-app/service/currentBackendUrl'

export interface HubRelease {
  /** `v0.1.119` */
  tag: string
  /** Published for testing: never offered as an update. */
  prerelease: boolean
  publishedAt: string
  /** Its notes, as Markdown. */
  notes: string
}

export interface HubReleases {
  /** The tag of the version offered to everyone. */
  latest: string | null
  /** Newest first. */
  releases: HubRelease[]
}

/**
 * Church Hub's versions and their notes, from the hub's own copies
 * (churchhub-backend/src/releases). Throws when it can't be read.
 */
export async function readHubReleases(): Promise<HubReleases> {
  const response = await fetch(`${HUB_URL}/cdn/releases/notes.json`)
  if (!response.ok) {
    throw new Error(`Church Hub's versions: HTTP ${response.status}`)
  }
  return response.json()
}
