import type { Download } from './pickDownloads'
import { RELEASES_URL } from '../site'

const RELEASE_DOWNLOADS = `${RELEASES_URL}/download/`

/**
 * Where an installer's link points: its file among this repository's
 * release downloads (`<tag>/<file>`, kept as one encoded path), else the
 * releases page.
 */
export function installerHref(installer: Download | undefined): string {
  const url = installer?.url ?? ''
  if (!url.startsWith(RELEASE_DOWNLOADS)) return RELEASES_URL
  return RELEASE_DOWNLOADS + encodeURI(url.slice(RELEASE_DOWNLOADS.length))
}
