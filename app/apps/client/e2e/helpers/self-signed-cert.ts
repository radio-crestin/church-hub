import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { makeTempDir, removeTempDir } from './temp-dir'

/**
 * A throwaway certificate for 127.0.0.1, made with openssl for one run (a
 * spec's https server; the browser is told to accept it), never stored.
 */
export function selfSignedCert(): { key: Buffer; cert: Buffer } {
  const dir = makeTempDir('church-hub-cert-')
  try {
    const key = join(dir, 'key.pem')
    const cert = join(dir, 'cert.pem')
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=127.0.0.1',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
        '-keyout',
        key,
        '-out',
        cert,
      ],
      { stdio: 'pipe', timeout: 30_000 },
    )
    return { key: readFileSync(key), cert: readFileSync(cert) }
  } finally {
    removeTempDir(dir)
  }
}
