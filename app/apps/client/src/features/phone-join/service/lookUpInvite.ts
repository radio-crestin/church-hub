import { trustedBackendUrl } from '~/features/app-links/service/trustedBackendUrl'
import { bindingOfJoinLink } from '~/features/public-app/service/bindingOfJoinLink'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import { DeviceRefusedError } from '~/features/public-app/service/fetchReadUrl'
import type { JoinFailure } from '~/features/public-app/service/openChurchSession'
import { parseJoinLink } from '~/features/public-app/service/parseJoinLink'
import { createLogger } from '~/utils/logger'
import { trustedJoinLink } from './trustedJoinLink'

const logger = createLogger('phone-join')

export type InviteLookup =
  | { kind: 'found'; church: ChurchBinding }
  | { kind: 'failed'; reason: JoinFailure }

const failed = (reason: JoinFailure): InviteLookup => ({
  kind: 'failed',
  reason,
})

/**
 * What Church Hub's sync service says of an invite (`#t=…` under
 * `/<slug>/join`, or a long `#c=…`), as the web app asks it: whose device
 * it is, the church, where the phone reads it from the cloud, and where
 * its computer answers when it is on (none with remote access off).
 */
export async function lookUpInvite(
  hash: string,
  slug: string | null,
): Promise<InviteLookup> {
  const link = parseJoinLink(hash, slug)
  if (!link) return failed('invalid')
  try {
    const church = await bindingOfJoinLink(trustedJoinLink(link))
    const relayUrl = trustedBackendUrl(church.relayUrl) ?? CURRENT_BACKEND_URL
    return { kind: 'found', church: { ...church, relayUrl } }
  } catch (error) {
    if (error instanceof DeviceRefusedError) return failed('refused')
    logger.warn('Could not reach the sync service to join', error)
    return failed('offline')
  }
}
