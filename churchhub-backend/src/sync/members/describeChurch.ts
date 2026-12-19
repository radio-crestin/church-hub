import type { OwnerIdentity } from '../owner/OwnerIdentity'
import type { ChurchState, UserRecord } from '../state/ChurchState'
import { isOwnedBy } from '../owner/isOwnedBy'

/**
 * How a signed-in account reaches a church: `member` as one of its users
 * (or its owner), `admin` as a Church Hub super admin who is none of them.
 */
export type ChurchAccess = 'member' | 'admin'

/** A church the signed-in account may open on the web app, as whom. */
export interface MemberChurch {
  churchId: string
  /** Its name as its owner set it, else its PC's. */
  name: string
  /** Its page's slug, once named. */
  slug: string | null
  city: string | null
  /** ISO 3166-1 alpha-2. */
  country: string | null
  access: ChurchAccess
  /** The signed-in account owns the church. */
  isOwner: boolean
  /** The user it opens as; null: an admin finds no active super admin to open it as. */
  userName: string | null
  /** Active users. */
  userCount: number
  /** Phones, browsers and other PCs with a live token (not the church server). */
  deviceCount: number
  /** The church's encrypted chat log on the backend is on (routes/chat.ts). */
  chatLog: boolean
  /** Unix seconds. */
  createdAt: number
  /** Unix seconds of the last accepted write. */
  updatedAt: number
}

/**
 * A church's public facts for the list, read from its (decrypted) state;
 * `account`: the signed-in one, when it may own the church.
 */
export function describeChurch(
  state: ChurchState,
  access: ChurchAccess,
  user: UserRecord | null,
  account: OwnerIdentity | null = null
): MemberChurch {
  const live = state.devices.filter((device) => device.revokedAt === null)
  const server = live.find((device) => device.isServer)
  return {
    churchId: state.id,
    name: state.profile?.name ?? server?.name ?? 'Church Hub',
    slug: state.profile?.slug ?? null,
    city: state.profile?.city || null,
    country: state.profile?.country || null,
    access,
    isOwner: account !== null && isOwnedBy(state.owner, account),
    userName: user?.name ?? null,
    userCount: state.users.filter((candidate) => candidate.isActive).length,
    deviceCount: live.filter((device) => !device.isServer).length,
    chatLog: state.chatLog === true,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  }
}

/** The church's first active super admin: whom a Church Hub admin opens it as. */
export const firstSuperAdmin = (state: ChurchState): UserRecord | null =>
  state.users.find((user) => user.isActive && user.isSuperAdmin) ?? null
