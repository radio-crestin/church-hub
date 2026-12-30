import type { X509Certificate } from 'node:crypto'
import { connect, type PeerCertificate } from 'node:tls'

/** Makes a program take one computer's own certificate, and no other. */
export interface ComputerTrust {
  ca: string
  checkServerIdentity: (
    host: string,
    shown: PeerCertificate,
  ) => Error | undefined
}

/** By https port: every test server has its own. */
const trusted = new Map<number, ComputerTrust>()

/**
 * The certificate shown at `port`. Node refuses it, as nobody vouches for one
 * a computer made itself, and nothing is sent: it is only looked at before.
 */
function certificateShownAt(port: number): Promise<X509Certificate> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: '127.0.0.1', port })
    socket.prependListener('secure', () => {
      const shown = socket.getPeerX509Certificate()
      if (shown) resolve(shown)
    })
    socket.on('secureConnect', () => socket.destroy())
    socket.on('error', reject)
    socket.on('close', () => reject(new Error(`No certificate at ${port}`)))
  })
}

const isAnother = (port: number) =>
  new Error(`Port ${port} shows another certificate than the computer's own`)

/**
 * Trusts the computer at the https `port` by its certificate's SHA-256, as
 * its phones do (`AB:CD:…`, docs/direct-link.md). Throws when the certificate
 * there is another.
 */
export async function trustComputer(
  port: number,
  fingerprint: string,
): Promise<void> {
  const shown = await certificateShownAt(port)
  if (shown.fingerprint256 !== fingerprint) throw isAnother(port)
  trusted.set(port, {
    ca: shown.toString(),
    // It names no address: its fingerprint is what says whose it is.
    checkServerIdentity: (_host, { fingerprint256 }) =>
      fingerprint256 === fingerprint ? undefined : isAnother(port),
  })
}

/** The TLS options for `address`, an https or wss one encryptedAddressOf gave. */
export function trustOf(address: string | URL): ComputerTrust {
  const trust = trusted.get(Number(new URL(address).port))
  if (!trust) throw new Error(`No certificate is known for ${address}`)
  return trust
}
