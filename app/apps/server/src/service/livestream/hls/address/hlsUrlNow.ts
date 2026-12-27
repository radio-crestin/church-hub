import { basename, dirname, join } from 'node:path'

import { createLogger } from '../../../../utils/logger'
import { streamsRoot } from '../../stream-session'
import { getHlsConfig } from '../config/getHlsConfig'
import { hlsUrlOf } from '../config/hlsUrlOf'
import { readUploadProgress } from '../upload/uploadProgress'

const logger = createLogger('hls-upload')

/**
 * A stream's HLS URL at the public address the bucket has now, for the one
 * it got when it ran: a wrong address corrected since corrects it too. As
 * it was when the settings point at another bucket, or this PC no longer
 * knows where the stream went.
 */
export async function hlsUrlNow(hlsUrl: string): Promise<string> {
  const config = getHlsConfig()
  const folder = basename(dirname(new URL(hlsUrl).pathname))
  const progress = await readUploadProgress(join(streamsRoot(), folder)).catch(
    (error) => {
      logger.warning(`${folder}: its upload progress is unreadable: ${error}`)
      return null
    },
  )
  if (
    !progress ||
    config?.endpoint !== progress.storage.endpoint ||
    config.bucket !== progress.storage.bucket
  )
    return hlsUrl
  const { pathPrefix } = progress.storage
  return hlsUrlOf({ ...config, pathPrefix }, folder)
}
