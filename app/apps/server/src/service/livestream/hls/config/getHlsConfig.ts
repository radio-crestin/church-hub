import type { HlsConfig } from './types'
import { getRawDatabase } from '../../../../db'
import { openSecret, secretPlaces } from '../../../secret-store'

interface HlsConfigRow {
  is_enabled: number
  endpoint: string
  region: string | null
  bucket: string
  path_prefix: string
  access_key_id: string
  secret_access_key: string
  public_base_url: string
  last_hls_url: string | null
}

/** The HLS bucket, its secret key opened, or null until one is saved. */
export function getHlsConfig(): HlsConfig | null {
  const row = getRawDatabase()
    .query<HlsConfigRow, []>(
      `SELECT is_enabled, endpoint, region, bucket, path_prefix, access_key_id,
              secret_access_key, public_base_url, last_hls_url
         FROM livestream_hls_storage WHERE id = 1`,
    )
    .get()
  if (!row) return null
  return {
    isEnabled: row.is_enabled === 1,
    endpoint: row.endpoint,
    region: row.region,
    bucket: row.bucket,
    pathPrefix: row.path_prefix,
    accessKeyId: row.access_key_id,
    // Unopenable (another computer's): asked for again, like a missing one.
    secretAccessKey:
      openSecret(row.secret_access_key, secretPlaces.hlsSecretAccessKey) ?? '',
    publicBaseUrl: row.public_base_url,
    lastHlsUrl: row.last_hls_url,
  }
}
