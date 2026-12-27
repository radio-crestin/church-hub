import type { HlsConfig, HlsConfigView } from './types'
import { toS3StorageView } from '../../../s3-storage'
import { hlsUrlNow } from '../address/hlsUrlNow'

/**
 * The config without its secret, for the client; the last stream's link at
 * the public address saved now.
 */
export async function toHlsConfigView(
  config: HlsConfig,
): Promise<HlsConfigView> {
  const { isEnabled, lastHlsUrl, ...storage } = config
  return {
    ...toS3StorageView(storage),
    isEnabled,
    lastHlsUrl: lastHlsUrl && (await hlsUrlNow(lastHlsUrl)),
  }
}
