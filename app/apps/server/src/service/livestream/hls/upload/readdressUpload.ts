import type { HlsUpload } from './types'
import { openBucket } from '../../../s3-storage'
import { getStreamSession, updateStreamSession } from '../../stream-session'
import { atHlsUrl } from '../address/atHlsUrl'
import { getHlsConfig } from '../config/getHlsConfig'
import { hlsUrlOf } from '../config/hlsUrlOf'

/**
 * Gives an upload the public address saved since it started, when it is
 * for the same bucket: its own URLs and, while it runs, its session's.
 */
export function readdressUpload(upload: HlsUpload): void {
  const config = getHlsConfig()
  const { storage, session } = upload
  if (
    config?.endpoint !== storage.endpoint ||
    config.bucket !== storage.bucket ||
    config.publicBaseUrl === storage.publicBaseUrl
  )
    return
  upload.storage = { ...storage, publicBaseUrl: config.publicBaseUrl }
  upload.bucket = openBucket(upload.storage, session.folder)
  upload.hlsUrl = hlsUrlOf(upload.storage, session.folder)
  upload.session = atHlsUrl(session, upload.hlsUrl)
  if (getStreamSession()?.id !== session.id) return
  const { hlsUrl, posterUrl } = upload.session
  updateStreamSession({ hlsUrl, posterUrl })
}
