import type { DirectLink } from '../types'

/** An address a link may name: an IPv4 one, never a name to look up. */
const ADDRESS = /^\d{1,3}(\.\d{1,3}){3}$/
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/
const TOKEN = /^[\w+/-]{4,256}$/

const toHex = (base64url: string) =>
  Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (char) =>
    char.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase(),
  ).join(':')

const fromHex = (fingerprint: string) =>
  btoa(
    fingerprint
      .split(':')
      .map((byte) => String.fromCharCode(Number.parseInt(byte, 16)))
      .join(''),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/**
 * How to call the church computer directly, and know it again, as the
 * parameters of a code's fragment: `key` its certificate, `at` its addresses
 * and port, `ice` the name it answers to.
 */
export function directLinkParams(link: DirectLink): Record<string, string> {
  return {
    key: fromHex(link.fingerprint),
    at: `${link.addresses.join(',')}:${link.port}`,
    ice: `${link.ufrag}.${link.pwd}`,
  }
}

/** The direct link in a code's fragment, or null when it holds none that is whole. */
export function readDirectLink(params: URLSearchParams): DirectLink | null {
  const [addressList = '', port] = (params.get('at') ?? '').split(':')
  const [ufrag = '', pwd = ''] = (params.get('ice') ?? '').split('.')
  let fingerprint = ''
  try {
    fingerprint = toHex(params.get('key') ?? '')
  } catch {
    return null
  }
  return toDirectLink({
    addresses: addressList.split(','),
    port: Number(port),
    ufrag,
    pwd,
    fingerprint,
  })
}

/**
 * A direct link that is one, or null: it is written into a connection's
 * description, so nothing else may be in it, wherever it was read.
 */
export function toDirectLink(value: unknown): DirectLink | null {
  const link = value as Partial<DirectLink> | null
  if (!link || !Array.isArray(link.addresses)) return null
  const addresses = link.addresses.filter((address) => ADDRESS.test(address))
  const { port = 0, ufrag = '', pwd = '', fingerprint = '' } = link
  const isWhole =
    Number.isInteger(port) &&
    port > 0 &&
    port < 65_536 &&
    TOKEN.test(ufrag) &&
    TOKEN.test(pwd) &&
    FINGERPRINT.test(fingerprint)
  return isWhole ? { addresses, port, ufrag, pwd, fingerprint } : null
}
