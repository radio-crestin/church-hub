import type { MemberChurch } from '~/features/public-app/service/webSignIn'

/** A church the signed-in Google account opens on the web app. */
export interface AccountChurch {
  churchId: string
  name: string
  /** Its page's slug (`<web app>/<slug>`), once named. */
  slug: string | null
  city: string | null
  /** ISO 3166-1 alpha-2. */
  country: string | null
  /** The account owns it. */
  isOwner: boolean
  /** member: one of its users (or its owner); admin: a Church Hub admin who is none. */
  access: 'member' | 'admin'
}

/** A church of the web app's member list (an older backend doesn't say who owns it). */
export function fromMemberChurch(
  church: MemberChurch & { isOwner?: boolean },
): AccountChurch {
  const { churchId, name, slug, city, country, access } = church
  return {
    churchId,
    name,
    slug,
    city,
    country,
    access,
    isOwner: church.isOwner ?? false,
  }
}
