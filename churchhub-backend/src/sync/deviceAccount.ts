import type { ChurchState, RoleRecord, UserRecord } from './state/ChurchState'

/**
 * The user a device writes as, and that user's role, as the service checks
 * its writes: what a browser opening the church needs to sign in before
 * the church's library arrives (its first page shows at once, the library
 * syncs behind it). The same rows the church's snapshot carries.
 */
export interface DeviceAccount {
  user: UserRecord
  role: RoleRecord | null
}

/** The device's account; null for the church server or a user gone. */
export function deviceAccount(state: ChurchState, userId: string | null): DeviceAccount | null {
  const user = userId ? state.users.find((candidate) => candidate.id === userId) : undefined
  if (!user) return null
  const role = state.roles.find((candidate) => candidate.id === user.roleId) ?? null
  return { user, role }
}

/** The OpenAPI schema of a DeviceAccount (or null). */
export const deviceAccountSchema = {
  type: ['object', 'null'],
  description:
    'The user the device writes as and its role, as the church’s library has them: a browser signs in with them before its first sync. Null for the church server.',
  properties: {
    user: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        roleId: { type: ['string', 'null'] },
        isSuperAdmin: { type: 'boolean' },
        isActive: { type: 'boolean' },
        permissions: { type: 'array', items: { type: 'string' } },
        email: { type: ['string', 'null'] },
      },
    },
    role: {
      type: ['object', 'null'],
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        permissions: { type: 'array', items: { type: 'string' } },
      },
    },
  },
}
