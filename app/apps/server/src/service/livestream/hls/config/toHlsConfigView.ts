import type { HlsConfig, HlsConfigView } from './types'
import { toS3StorageView } from '../../../s3-storage'

/** The config without its secret, for the client. */
export function toHlsConfigView(config: HlsConfig): HlsConfigView {
  const { isEnabled, lastHlsUrl, ...storage } = config
  return { ...toS3StorageView(storage), isEnabled, lastHlsUrl }
}
