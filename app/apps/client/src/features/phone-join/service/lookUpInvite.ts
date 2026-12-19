import { trustedBackendUrl } from '~/features/app-links/service/trustedBackendUrl'
import { bindingOfJoinLink } from '~/features/public-app/service/bindingOfJoinLink'
import { HUB_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import { DeviceRefusedError } from '~/features/public-app/service/fetchReadUrl'
import type { JoinFailure } from '~/features/public-app/service/openChurchSession'
import { parseJoinLink } from '~/features/public-app/service/parseJoinLink'
import { createLogger } from '~/utils/logger'
import { trustedJoinLink } from './trustedJoinLink'

const logger = createLogger('phone-join')

/** Where the invite's church computer answers, and the invite's device token. */
export interface Invite {
  room: string
  relayUrl: string
  token: string
  /** The church's id on Church Hub Cloud. */
  churchId: string
  /** The Church Hub backend that accepted the invite's token. */
  serviceUrl: string
  /** Absent: the church isn't named yet. */
  churchName?: string
}

/** Why an invite can't connect the phone: the web app's reasons, or no computer to reach. */
export type InviteFailure = JoinFailure | 'unreachable'

export type InviteLookup =
  | { kind: 'found'; invite: Invite }
  | { kind: 'failed'; reason: InviteFailure }

const failed = (reason: InviteFailure): InviteLookup => ({
  kind: 'failed',
  reason,
})

/**
 * What Church Hub's sync service says of an invite (`#t=…` under
 * `/<slug>/join`, or a long `#c=…`), as the web app asks it: whose device
 * it is and where the church computer answers. Only a computer with
 * remote access on names a room the phone can reach from anywhere.
 */
export async function lookUpInvite(
  hash: string,
  slug: string | null,
): Promise<InviteLookup> {
  const link = parseJoinLink(hash, slug)
  if (!link) return failed('invalid')
  try {
    const binding = await bindingOfJoinLink(trustedJoinLink(link))
    if (!binding.pcSignalId) return failed('unreachable')
    return {
      kind: 'found',
      invite: {
        room: binding.pcSignalId,
        relayUrl: trustedBackendUrl(binding.relayUrl) ?? HUB_BACKEND_URL,
        token: binding.token,
        churchId: binding.churchId,
        serviceUrl: binding.serviceUrl,
        churchName: binding.churchName,
      },
    }
  } catch (error) {
    if (error instanceof DeviceRefusedError) return failed('refused')
    logger.warn('Could not reach the sync service to join', error)
    return failed('offline')
  }
}
