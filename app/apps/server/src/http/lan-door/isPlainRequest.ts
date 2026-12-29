import { getExtraTrustedOrigins } from '../../middleware/origins/getExtraTrustedOrigins'
import { parseHttpOrigin } from '../../middleware/origins/parseHttpOrigin'
import { cameEncrypted } from '../../utils/peerAddress'
import { getRequestPeer, isLoopbackAddress } from '../../utils/request-peer'
import type { FetchServer } from '../fetchServer'

/**
 * Whether a request crossed the network readable by anyone on it: from
 * another device, with no encryption. A deployment behind a proxy of its own
 * names its https address as trusted: what arrives under that name was
 * encrypted up to the proxy.
 */
export function isPlainRequest(req: Request, server: FetchServer): boolean {
  if (cameEncrypted(req, server)) return false
  const peer = getRequestPeer(req)
  if (peer && isLoopbackAddress(peer)) return false
  const named = parseHttpOrigin(`https://${req.headers.get('host')}`)
  return !named || !getExtraTrustedOrigins().includes(named)
}
