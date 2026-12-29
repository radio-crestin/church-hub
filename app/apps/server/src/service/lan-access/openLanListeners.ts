import { getListenHost } from '../../utils/listenHost'
import { createLogger } from '../../utils/logger'
import { registerStandInListener } from '../../utils/peerAddress'
import { getServerPort } from '../../utils/serverPort'
import { getTestLanPort, TEST_LAN_PEER } from '../../utils/testLanListener'
import { openDirectLink } from '../direct-link'
import { linkIdentity } from '../direct-link/linkIdentity'
import { getExternalInterfaces } from '../network/getExternalInterfaces'

const logger = createLogger('lan-access')

interface LanServer {
  /** The address the running server listens on. */
  hostname: string
  /** Serves the same app on another address, over https with `tls`; its port. */
  serveOn: (hostname: string, port: number, tls?: LanCertificate) => number
}

interface LanCertificate {
  cert: string
  key: string
}

let server: LanServer | undefined
/** The addresses (or the e2e stand-in, as "stand-in") listened on so far. */
const listening = new Set<string>()

/** The running server: the LAN listeners answer the same way. */
export function setLanServer(running: LanServer): void {
  server = running
}

function listen(key: string, hostname: string, port: number): void {
  if (!server || listening.has(key)) return
  try {
    server.serveOn(hostname, port)
    listening.add(key)
  } catch (error) {
    logger.warning(`No LAN listener on ${hostname}:${port}: ${error}`)
  }
}

let httpsPort: number | null = null
let isOpeningHttps = false

/** The port programs on the network call the API on, once it listens. */
export const getLanHttpsPort = (): number | null => httpsPort

/**
 * The same server over https, with the certificate this computer made itself
 * (service/direct-link): for a program that calls the API from another
 * computer, which can't open the direct link and is told which certificate
 * to trust. A browser would stop at its warning, so no link leads here.
 */
async function listenOverHttps(): Promise<void> {
  if (!server || isOpeningHttps || httpsPort !== null) return
  isOpeningHttps = true
  const isTest = getTestLanPort() !== undefined
  // The server's own number, moved to where https is looked for: 3000, 3443.
  const port = isTest ? 0 : getServerPort() + 443
  try {
    const { certPem, keyPem } = await linkIdentity()
    const hostname =
      isTest || process.env.CHURCH_HUB_LISTEN_HOST ? getListenHost() : '0.0.0.0'
    httpsPort = server.serveOn(hostname, port, { cert: certPem, key: keyPem })
    if (isTest) {
      registerStandInListener(httpsPort, TEST_LAN_PEER, { encrypted: true })
    }
  } catch (error) {
    logger.warning(`No https listener on ${port}: ${error}`)
  } finally {
    isOpeningHttps = false
  }
}

/**
 * Lets devices on the church network reach the running server, without a
 * restart: a listener on each of this computer's network addresses, next to
 * the loopback one (both bind on every OS, unlike 0.0.0.0 next to
 * 127.0.0.1). Called again for each new link, it adds an address the
 * computer has got since. A server started with LAN access on listens on
 * every interface already; the e2e suite's opens its stand-in port instead.
 * Beside them opens the direct link, which everything but the app's own
 * files goes through (http/lan-door).
 */
export function openLanListeners(): void {
  if (!server) return
  void openDirectLink()
  void listenOverHttps()
  const standIn = getTestLanPort()
  if (standIn) {
    registerStandInListener(standIn, TEST_LAN_PEER)
    return listen('stand-in', '127.0.0.1', standIn)
  }
  if (server.hostname !== '127.0.0.1') return
  for (const { address } of getExternalInterfaces()) {
    listen(address, address, getServerPort())
  }
}
