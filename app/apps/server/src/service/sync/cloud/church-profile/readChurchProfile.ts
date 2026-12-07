import { churchPageUrl } from './churchPageUrl'
import type { ChurchProfile } from './types'
import type { CloudIdentity } from '../cloudIdentityStore'

/** The connected church's profile as kept here, or null when not named yet. */
export function readChurchProfile(
  identity: Pick<
    CloudIdentity,
    'churchName' | 'churchCity' | 'churchCountry' | 'churchSlug'
  >,
): ChurchProfile | null {
  const { churchName, churchCity, churchCountry, churchSlug } = identity
  if (!churchName || !churchCity || !churchCountry || !churchSlug) return null
  return {
    name: churchName,
    city: churchCity,
    country: churchCountry,
    slug: churchSlug,
    pageUrl: churchPageUrl(churchSlug),
  }
}
