import { ownerTarget } from './ownerChurches'
import { serviceError, syncServiceRequest } from './syncServiceRequest'
import type { RequestContext } from '../../../middleware/types'

/** A church the signed-in owner's Google account may open on the web app. */
export interface AccountChurch {
  churchId: string
  name: string
  /** Its page's slug (`<web app>/<slug>`), once named. */
  slug: string | null
  city: string | null
  /** ISO 3166-1 alpha-2. */
  country: string | null
  /** The account owns it (else it is one of its users). */
  isOwner: boolean
  /** The user the account opens it as. */
  userName: string | null
}

/**
 * The churches the signed-in owner's account opens on the web app: those
 * it owns and those where it is a user (the service's member list, with
 * the owner's ticket).
 */
export async function listAccountChurches(
  caller: RequestContext | null,
): Promise<{
  email: string
  churches: AccountChurch[]
}> {
  const { target } = await ownerTarget(caller)
  const response = await syncServiceRequest<{
    email: string
    churches: (AccountChurch & { isOwner?: boolean })[]
  }>(target, 'GET', '/member/churches')
  if (response.status !== 200) throw serviceError(response)
  return {
    email: response.body.email,
    churches: response.body.churches.map((church) => ({
      churchId: church.churchId,
      name: church.name,
      slug: church.slug,
      city: church.city,
      country: church.country,
      isOwner: church.isOwner ?? false,
      userName: church.userName,
    })),
  }
}
