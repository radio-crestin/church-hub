/**
 * Checks an updater .sig against the public key compiled into the app
 * (plugins.updater.pubkey), as the installed app will before it installs the
 * update: a signature from any other key would leave every Mac unable to
 * update. Both are minisign, base64-wrapped by Tauri; the signature is
 * Ed25519 over the file's BLAKE2b-512 hash ("ED").
 */
import { createHash, createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'

/** DER prefix that turns a raw 32-byte Ed25519 key into an SPKI one. */
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

/** The second line of a base64-wrapped minisign file, decoded. */
function minisignPayload(wrapped: string): Buffer {
  const line = Buffer.from(wrapped, 'base64').toString('utf8').split('\n')[1]
  return Buffer.from(line ?? '', 'base64')
}

export function verifyUpdaterSignature(
  file: string,
  signature: string,
  pubkey: string,
): void {
  const key = minisignPayload(pubkey)
  const sig = minisignPayload(signature)
  if (sig.subarray(0, 2).toString() !== 'ED')
    throw new Error(`${file}.sig is not a prehashed minisign signature`)
  if (!sig.subarray(2, 10).equals(key.subarray(2, 10))) {
    throw new Error(
      `${file}.sig was made with key ${sig.subarray(2, 10).toString('hex')}, the app trusts ${key.subarray(2, 10).toString('hex')}`,
    )
  }
  const publicKey = createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, key.subarray(10)]),
    format: 'der',
    type: 'spki',
  })
  const digest = createHash('blake2b512').update(readFileSync(file)).digest()
  if (!verify(null, digest, publicKey, sig.subarray(10)))
    throw new Error(`${file}.sig does not verify against the app's pubkey`)
}
