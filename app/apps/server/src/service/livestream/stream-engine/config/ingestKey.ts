import { randomBytes } from 'node:crypto'

import { readServerSecret, upsertServerSecret } from '../../../server-secrets'

const INGEST_KEY = 'livestream_ingest_key'

/**
 * The stream key OBS sends to Church Hub's RTMP ingest with: made on first
 * use, kept sealed, shown only to who may change the settings (to copy into
 * OBS). The ingest drops a stream that comes with another key.
 */
export function getIngestKey(): string {
  return readServerSecret(INGEST_KEY) ?? renewIngestKey()
}

/** A new key: OBS must be given it again. */
export function renewIngestKey(): string {
  const key = randomBytes(15).toString('base64url')
  upsertServerSecret(INGEST_KEY, key)
  return key
}
