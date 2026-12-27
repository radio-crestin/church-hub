import type { HlsUpload } from './types'
import { openBucket } from '../../../s3-storage'
import { getStreamSession, updateStreamSession } from '../../stream-session'
import { atHlsUrl } from '../address/atHlsUrl'
import { opensPlaylist } from '../address/opensPlaylist'
import { getHlsConfig } from '../config/getHlsConfig'
import { hlsUrlOf } from '../config/hlsUrlOf'

/** The public address saved now, when it is another one of the upload's bucket. */
function newAddressOf({ storage }: HlsUpload): string | null {
  const config = getHlsConfig()
  return config?.endpoint === storage.endpoint &&
    config.bucket === storage.bucket &&
    config.publicBaseUrl !== storage.publicBaseUrl
    ? config.publicBaseUrl
    : null
}

/**
 * Gives an upload the public address saved since it started: its own URLs
 * and, while it runs, its session's. Not one that opens nothing while the
 * one it has plays: people may be watching there.
 */
export async function readdressUpload(upload: HlsUpload): Promise<void> {
  const publicBaseUrl = newAddressOf(upload)
  if (publicBaseUrl === null) return
  const storage = { ...upload.storage, publicBaseUrl }
  const hlsUrl = hlsUrlOf(storage, upload.session.folder)
  const [opens, plays] = await Promise.all([
    opensPlaylist(hlsUrl),
    opensPlaylist(upload.hlsUrl),
  ])
  if (plays && !opens) return
  // Another save came meanwhile: that one's to look at.
  if (newAddressOf(upload) !== publicBaseUrl) return
  upload.storage = storage
  upload.bucket = openBucket(storage, upload.session.folder)
  upload.hlsUrl = hlsUrl
  upload.session = atHlsUrl(upload.session, hlsUrl)
  if (getStreamSession()?.id !== upload.session.id) return
  const { hlsUrl: sessionUrl, posterUrl } = upload.session
  updateStreamSession({ hlsUrl: sessionUrl, posterUrl })
}
