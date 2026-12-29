import { findAtAddress } from './findAtAddress'
import { openComputerTunnel } from './openComputerTunnel'
import { parsePairingUrl } from './pairingUrl'

const LOOK_MS = 4000

/**
 * Whether the computer of a scanned or typed code answers encrypted; false
 * too for one from before, which is asked in the open instead. Throws when a
 * new code's computer isn't there.
 */
export async function canReachComputer(
  code: string,
  baseUrl: string,
): Promise<boolean> {
  const known = parsePairingUrl(code)
  const found = known?.link ?? (await findAtAddress(baseUrl, LOOK_MS))
  if (!found || found === 'open') return false
  const relay = known?.relay ?? null
  const tunnel = await openComputerTunnel({ link: found, relay })
  tunnel.close()
  return true
}
