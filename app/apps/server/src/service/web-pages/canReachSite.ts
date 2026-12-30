import net from 'node:net'
import tls from 'node:tls'

import { addressesOf } from './addressesOf'
import { isOwnHost } from './isOwnHost'
import { createLogger } from '../../utils/logger'

const logger = createLogger('web-pages')

const ANSWER_WITHIN_MS = 12_000
/** The e2e servers reach no network: there a `dead.` site is down, a `slow.` one takes its time. */
const IS_TEST = process.env.CHURCH_HUB_TEST_WEB_PAGES === 'true'

/** Connects to one address of the site, and hangs up. */
function connect({ protocol, port, hostname }: URL, address: string) {
  const name = hostname.replace(/^\[|\]$/g, '')
  return new Promise<void>((resolve, reject) => {
    const socket =
      protocol === 'https:'
        ? tls.connect({
            host: address,
            port: Number(port) || 443,
            servername: net.isIP(name) ? undefined : name,
          })
        : net.connect({ host: address, port: Number(port) || 80 })
    const end = (settle: () => void) => {
      clearTimeout(timer)
      socket.destroy()
      settle()
    }
    const timer = setTimeout(
      () => end(() => reject(new Error(`${address} says nothing`))),
      ANSWER_WITHIN_MS,
    )
    socket.on('error', (error: Error) => end(() => reject(error)))
    socket.on(protocol === 'https:' ? 'secureConnect' : 'connect', () =>
      end(resolve),
    )
  })
}

/**
 * Whether the site answers at all: the web views of the three systems tell a
 * dead address apart in three ways, or not at all. It connects to the very
 * addresses it checked, never to this computer: a name may lead elsewhere the
 * next time it is asked.
 */
export async function canReachSite(address: string): Promise<boolean> {
  const url = new URL(address)
  const addresses = await addressesOf(url.hostname)
  if (addresses.some(isOwnHost)) {
    logger.warning(`${url.hostname} leads to this computer`)
    return false
  }
  if (IS_TEST) {
    if (url.hostname.startsWith('slow.')) await Bun.sleep(1000)
    return !url.hostname.startsWith('dead.')
  }
  try {
    await Promise.any(addresses.map((address) => connect(url, address)))
    return true
  } catch (error) {
    const reasons = error instanceof AggregateError ? error.errors : [error]
    logger.info(`The site does not answer: ${reasons.join(', ')}`)
    return false
  }
}
