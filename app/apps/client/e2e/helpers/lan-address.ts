import type { LookupFunction } from 'node:net'

import { trustComputer } from './trusted-computer'
import { TEST_LAN_PORT } from '../../playwright.config'

/**
 * The test server's LAN stand-in (T-193). The server listens on loopback only,
 * so Windows raises no firewall prompt, and requests on its second port
 * (TEST_LAN_PORT) count as coming from a device on the church network: the
 * server judges "local" by the connection, so a Host header alone can't fake
 * it. Devices reach it by a name that, like a LAN address, the app doesn't
 * take for localhost; Chromium (playwright.config.ts) and `lanLookup` resolve
 * it to 127.0.0.1.
 */
export const LAN_HOST = 'church-hub-lan.test'

export function lanAddress(): string {
  return LAN_HOST
}

/** The test server's URL as a LAN device reaches it. */
export function lanBaseUrl(): string {
  return `http://${LAN_HOST}:${TEST_LAN_PORT}`
}

/**
 * The https address a server gives programs on the network, asked at its open
 * one; the certificate there is trusted from then on (trustingAgent), if it is the
 * one the server says is its own.
 */
export async function encryptedAddressOf(openURL: string): Promise<string> {
  const { hostname, port } = new URL(openURL)
  const response = await fetch(`http://127.0.0.1:${port}/api/direct-link`)
  const { data } = (await response.json()) as {
    data: { httpsPort: number; link: { fingerprint: string } }
  }
  await trustComputer(data.httpsPort, data.link.fingerprint)
  return `https://${hostname}:${data.httpsPort}`
}

let encryptedLan: Promise<string> | null = null

/**
 * The LAN stand-in's https address for its open one, where only what the door
 * answers is served (docs/direct-link.md); any other address as it is.
 */
export async function asEncryptedLan(baseURL: string): Promise<string> {
  if (new URL(baseURL).port !== TEST_LAN_PORT) return baseURL
  encryptedLan ??= encryptedAddressOf(lanBaseUrl()).catch((error) => {
    encryptedLan = null
    throw error
  })
  return encryptedLan
}

/** A `lookup` for Node's http client that resolves LAN_HOST to 127.0.0.1. */
export const lanLookup = ((_hostname, options, callback) => {
  if (typeof options === 'object' && options?.all) {
    callback(null, [{ address: '127.0.0.1', family: 4 }])
  } else {
    callback(null, '127.0.0.1', 4)
  }
}) as LookupFunction
