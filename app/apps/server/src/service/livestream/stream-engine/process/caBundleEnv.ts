import { existsSync } from 'node:fs'

/** Where macOS and the main Linux families keep their CA certificates. */
const CA_BUNDLES = [
  '/etc/ssl/cert.pem', // macOS, Arch, Alpine
  '/etc/ssl/certs/ca-certificates.crt', // Debian, Ubuntu
  '/etc/pki/tls/certs/ca-bundle.crt', // Fedora, RHEL
  '/etc/ssl/ca-bundle.pem', // openSUSE
]

/**
 * The CA certificates FFmpeg checks YouTube's RTMPS certificate against.
 * The macOS and Linux builds use OpenSSL, which looks in its build
 * machine's folders and so refuses every certificate; they get the OS's
 * bundle. Windows' build uses the system's own store (Schannel).
 */
export function caBundleEnv(): Record<string, string> {
  if (process.platform === 'win32' || process.env.SSL_CERT_FILE) return {}
  const bundle = CA_BUNDLES.find((path) => existsSync(path))
  return bundle ? { SSL_CERT_FILE: bundle } : {}
}
