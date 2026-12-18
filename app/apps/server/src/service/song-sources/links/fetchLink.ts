import { DownloadError } from './DownloadError'
import { downloadLink } from './downloadLink'
import { createLogger } from '../../../utils/logger'
import { readBundledLibraryFile } from '../featured/readBundledLibraryFile'

const logger = createLogger('song-sources')

/**
 * Downloads a shared link's bytes (see downloadLink). With no connection, a
 * featured library's file the installer shipped is read instead, so its
 * songs can be imported offline; an HTTP refusal is never replaced.
 */
export async function fetchLink(link: string): Promise<Uint8Array> {
  try {
    return await downloadLink(link)
  } catch (error) {
    if (error instanceof DownloadError) throw error
    const bundled = readBundledLibraryFile(link)
    if (!bundled) throw error
    logger.info(`Offline (${error}): reading the installer's copy of ${link}`)
    return bundled
  }
}
