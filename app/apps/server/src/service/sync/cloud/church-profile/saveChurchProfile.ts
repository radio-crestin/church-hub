import { readChurchProfile } from './readChurchProfile'
import {
  type ChurchProfile,
  type ChurchProfileInput,
  SlugTakenError,
} from './types'
import { getCloudIdentity, updateCloudIdentity } from '../cloudIdentityStore'
import { requireOwnerSession } from '../ownerSession'
import { serviceError, syncServiceRequest } from '../syncServiceRequest'

interface SavedProfile {
  name: string
  city: string
  country: string
  slug: string
}

/**
 * Names this PC's church on Church Hub Cloud (name, city, country, and a
 * slug: the one asked for, else the current one or one the service derives
 * from the name and city), as its signed-in owner, and keeps the result
 * here. Throws SlugTakenError when another church has the slug asked for.
 * `ticket`: the owner's, from a sign-in being completed (default: the
 * signed-in owner's).
 */
export async function saveChurchProfile(
  input: ChurchProfileInput,
  ticket: string = requireOwnerSession().ticket,
): Promise<ChurchProfile> {
  const identity = await getCloudIdentity()
  if (!identity) throw new Error('not_connected')
  const response = await syncServiceRequest<
    SavedProfile & { suggestion?: string | null }
  >(
    { serviceUrl: identity.serviceUrl, ownerTicket: ticket },
    'PUT',
    `/owner/churches/${encodeURIComponent(identity.churchId)}/profile`,
    input,
  )
  if (response.status === 409 && response.body.code === 'slug_taken') {
    throw new SlugTakenError(response.body.suggestion ?? null)
  }
  if (response.status !== 200) throw serviceError(response)
  const saved = {
    churchName: response.body.name,
    churchCity: response.body.city,
    churchCountry: response.body.country,
    churchSlug: response.body.slug,
  }
  await updateCloudIdentity(saved)
  return readChurchProfile(saved) as ChurchProfile
}
