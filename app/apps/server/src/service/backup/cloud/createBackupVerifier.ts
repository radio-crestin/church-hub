import { createHash, randomBytes } from 'node:crypto'

/**
 * A verifier this server keeps and the challenge (its base64url SHA-256)
 * that rides through the browser: the grant the sign-in hands back opens a
 * session only with the verifier, so a grant copied from the browser's
 * history is useless to anyone else.
 */
export function createBackupVerifier(): {
  verifier: string
  challenge: string
} {
  const verifier = randomBytes(32).toString('base64url')
  return {
    verifier,
    challenge: createHash('sha256').update(verifier).digest('base64url'),
  }
}
