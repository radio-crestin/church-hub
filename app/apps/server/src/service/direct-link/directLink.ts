import { linkIdentity } from './linkIdentity'
import { type Front, openFront } from './openFront'
import { getListenHost } from '../../utils/listenHost'
import { createLogger } from '../../utils/logger'
import { getServerPort } from '../../utils/serverPort'
import { getTestLanPort } from '../../utils/testLanListener'
import { getExternalInterfaces } from '../network/getExternalInterfaces'
import { closeDevicePeers } from '../remote-access/devicePeers'

const logger = createLogger('direct-link')
const LOOPBACK = '127.0.0.1'

let front: Promise<Front | null> | null = null

/**
 * Where the front listens: the server's own port number, over UDP, so one
 * number is all a firewall has to let in (the e2e suite's: its stand-in's).
 */
const linkPort = () => getTestLanPort() ?? getServerPort()

/** What a device needs to call this computer directly, and know it again. */
export interface DirectLink {
  /** This computer's addresses on its networks, the likeliest first. */
  addresses: string[]
  port: number
  ufrag: string
  pwd: string
  /** SHA-256 of the certificate it answers with (`AB:CD:…`). */
  fingerprint: string
}

export async function describeDirectLink(): Promise<DirectLink> {
  const { ufrag, pwd, fingerprint } = await linkIdentity()
  const addresses =
    getListenHost() === LOOPBACK && getTestLanPort()
      ? [LOOPBACK]
      : getExternalInterfaces().map(({ address }) => address)
  return { addresses, port: linkPort(), ufrag, pwd, fingerprint }
}

/** Opens the front, once: devices on the network can call from then on. */
export function openDirectLink(): Promise<Front | null> {
  const hostname = getTestLanPort() ? LOOPBACK : getHostname()
  front ??= openFront(hostname, linkPort()).catch((error) => {
    logger.error(`The direct link didn't open: ${error}`)
    front = null
    return null
  })
  return front
}

/**
 * Every network address, even in the run that turned the network on, whose
 * web server still listens on this machine's own (openLanListeners).
 */
const getHostname = () =>
  process.env.CHURCH_HUB_LISTEN_HOST ? getListenHost() : '0.0.0.0'

/** As the server stops, so devices hear it at once. */
export async function closeDirectLink(): Promise<void> {
  closeDevicePeers('direct')
  ;(await front)?.close()
  front = null
}
