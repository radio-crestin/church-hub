import { randomBytes, X509Certificate } from 'node:crypto'
import {
  CipherContext,
  HashAlgorithm,
  NamedCurveAlgorithm,
  SignatureAlgorithm,
} from 'werift'

import { readServerSecret, upsertServerSecret } from '../server-secrets'

const SECRET = 'direct_link_identity'

/** How werift signs with this computer's key. */
const SIGNATURE = {
  hash: HashAlgorithm.sha256_4,
  signature: SignatureAlgorithm.ecdsa_3,
}

interface StoredIdentity {
  certPem: string
  keyPem: string
  ufrag: string
  pwd: string
}

/**
 * What makes this computer the same one each time a device connects: the
 * certificate it made itself, whose fingerprint devices remember, and the
 * name and password a device calls it by with no introduction (ICE's, no
 * secret: they only keep noise off the port).
 */
export interface LinkIdentity extends StoredIdentity {
  /** SHA-256 of the certificate, as SDP writes it (`AB:CD:…`). */
  fingerprint: string
}

let identity: Promise<LinkIdentity> | null = null

async function makeIdentity(): Promise<StoredIdentity> {
  const { certPem, keyPem } =
    await CipherContext.createSelfSignedCertificateWithKey(
      SIGNATURE,
      NamedCurveAlgorithm.secp256r1_23,
    )
  const made = {
    certPem,
    keyPem,
    ufrag: randomBytes(6).toString('hex'),
    pwd: randomBytes(16).toString('hex'),
  }
  upsertServerSecret(SECRET, JSON.stringify(made))
  return made
}

async function loadIdentity(): Promise<LinkIdentity> {
  const stored = readServerSecret(SECRET)
  const kept: StoredIdentity = stored
    ? JSON.parse(stored)
    : await makeIdentity()
  const { fingerprint256 } = new X509Certificate(kept.certPem)
  return { ...kept, fingerprint: fingerprint256 }
}

/** This computer's identity, made on first use and kept, sealed. */
export function linkIdentity(): Promise<LinkIdentity> {
  identity ??= loadIdentity().catch((error) => {
    // Asked again next time: a locked secret store may open meanwhile.
    identity = null
    throw error
  })
  return identity
}

/** The identity as werift takes it: every device meets the same certificate. */
export async function dtlsKeys() {
  const { certPem, keyPem } = await linkIdentity()
  return { certPem, keyPem, signatureHash: SIGNATURE }
}
