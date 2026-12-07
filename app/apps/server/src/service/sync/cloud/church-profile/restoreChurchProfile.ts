import type { ChurchProfileInput } from './types'
import { updateCloudIdentity } from '../cloudIdentityStore'

/**
 * Keeps here the profile the service has for a church this PC just took
 * over (a recovery), so its page's address shows without naming it again.
 */
export async function restoreChurchProfile(
  profile: ChurchProfileInput | null,
): Promise<void> {
  if (!profile?.slug) return
  await updateCloudIdentity({
    churchName: profile.name,
    churchCity: profile.city,
    churchCountry: profile.country,
    churchSlug: profile.slug,
  })
}
