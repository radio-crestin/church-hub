import { getHlsConfig } from './getHlsConfig'
import type { HlsConfig, HlsConfigInput } from './types'
import { getRawDatabase } from '../../../../db'
import { resolveS3Storage } from '../../../s3-storage'
import { sealSecret, secretPlaces } from '../../../secret-store'
import { tellHlsConfigSaved } from '../address/onHlsConfigSaved'

/**
 * Saves the HLS bucket and whether streams upload to it. A missing secret
 * keeps the stored one, but only for the same endpoint (resolveS3Storage).
 * What shows streams' addresses hears of it (onHlsConfigSaved).
 */
export function upsertHlsConfig(input: HlsConfigInput): HlsConfig {
  const stored = getHlsConfig()
  const storage = resolveS3Storage(
    input,
    stored,
    secretPlaces.hlsSecretAccessKey,
  )
  const config: HlsConfig = {
    ...storage,
    isEnabled: input.isEnabled === true,
    lastHlsUrl: stored?.lastHlsUrl ?? null,
  }

  getRawDatabase()
    .query(
      `INSERT INTO livestream_hls_storage (id, is_enabled, endpoint, region,
         bucket, path_prefix, access_key_id, secret_access_key,
         public_base_url)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET is_enabled = excluded.is_enabled,
         endpoint = excluded.endpoint, region = excluded.region,
         bucket = excluded.bucket, path_prefix = excluded.path_prefix,
         access_key_id = excluded.access_key_id,
         secret_access_key = excluded.secret_access_key,
         public_base_url = excluded.public_base_url,
         updated_at = unixepoch()`,
    )
    .run(
      config.isEnabled ? 1 : 0,
      config.endpoint,
      config.region,
      config.bucket,
      config.pathPrefix,
      config.accessKeyId,
      sealSecret(config.secretAccessKey, secretPlaces.hlsSecretAccessKey),
      config.publicBaseUrl,
    )
  tellHlsConfigSaved()
  return config
}
