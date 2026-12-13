import { randomBytes } from 'node:crypto'

import { readServerSecret, upsertServerSecret } from '../../../server-secrets'

const INGEST_KEY = 'livestream_ingest_key'
/** The keys given out before the current one, newest first: sealed too. */
const PAST_KEYS = 'livestream_ingest_past_keys'
const PAST_KEYS_KEPT = 20

/**
 * The SRT passphrase OBS streams to Church Hub with: made on first use,
 * kept sealed, shown only to who may change the settings (to copy into
 * OBS). The ingest refuses a caller without it.
 */
export function getIngestKey(): string {
  return readServerSecret(INGEST_KEY) || renewIngestKey()
}

function pastIngestKeys(): string[] {
  const stored = readServerSecret(PAST_KEYS)
  return stored ? (JSON.parse(stored) as string[]) : []
}

/** A new key: OBS must be given it again. The old one is still known. */
export function renewIngestKey(): string {
  const old = readServerSecret(INGEST_KEY)
  if (old) {
    const past = [old, ...pastIngestKeys()].slice(0, PAST_KEYS_KEPT)
    upsertServerSecret(PAST_KEYS, JSON.stringify(past))
  }
  const key = randomBytes(15).toString('base64url')
  upsertServerSecret(INGEST_KEY, key)
  return key
}

/** Whether Church Hub gave out `key`: the current key or an earlier one. */
export function isIssuedIngestKey(key: string): boolean {
  return (
    key !== '' && (key === getIngestKey() || pastIngestKeys().includes(key))
  )
}
