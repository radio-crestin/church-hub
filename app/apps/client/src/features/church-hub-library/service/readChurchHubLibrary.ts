import type { LibraryManifest } from '@church-hub/song-formats'

import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import { fetchManifest } from '~/features/public-app/service/publicLibrary'

/** Church Hub's own library on the backend (its curated one). */
const CHURCH_HUB_LIBRARY = 'church-hub'

export interface ChurchHubLibrary {
  manifestUrl: string
  manifest: LibraryManifest
}

/** Church Hub's library: the backend names its manifest, the bucket serves it. */
export async function readChurchHubLibrary(): Promise<ChurchHubLibrary> {
  const response = await fetch(
    `${CURRENT_BACKEND_URL}/sync/libraries/${CHURCH_HUB_LIBRARY}`,
  )
  if (!response.ok) throw new Error(`Library: ${response.status}`)
  const { manifestUrl } = (await response.json()) as { manifestUrl: string }
  const manifest = await fetchManifest(manifestUrl)
  if (!manifest) throw new Error('No Church Hub library')
  return { manifestUrl, manifest }
}
