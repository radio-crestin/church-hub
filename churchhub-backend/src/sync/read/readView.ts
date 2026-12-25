import type { Access } from '../applyAccessChange'
import { ALL_PERMISSIONS, loadPermissions } from '../loadPermissions'

/**
 * The parts of a church's library a device may read, each opened by the
 * permission the app's own pages ask for it.
 */
const PARTS = {
  songs: ['songs.view'],
  bible: ['bible.view'],
  programs: ['programs.view'],
  music: ['music.use'],
  settings: ['settings.view', 'settings.edit'],
  // Whoever manages accounts sends whole ones back, so reads them whole.
  people: ['users.view', 'users.create', 'users.edit', 'users.delete'],
  screens: ['displays.view'],
  live: ['control_room.view'],
} as const

export type ReadPart = keyof typeof PARTS

/** What one user's devices read from the cloud. */
export interface ReadView {
  userId: string | null
  /** The user's own role, which their device signs them in with. */
  roleId: string | null
  parts: ReadonlySet<ReadPart>
  /** The whole library, as the church PC keeps it: a super admin's. */
  whole: boolean
}

/**
 * What `userId` may read of the church as its roles and accounts stand now;
 * null for a user who is gone or deactivated: nothing at all.
 */
export function readView(access: Access, userId: string | null): ReadView | null {
  const granted = loadPermissions(access, { isServer: false, userId })
  if (granted === null) return null
  const whole = granted === ALL_PERMISSIONS
  const parts = Object.entries(PARTS).filter(
    ([, permissions]) => whole || permissions.some((permission) => granted.has(permission))
  )
  const roleId = access.users.find((user) => user.id === userId)?.roleId ?? null
  return { userId, roleId, whole, parts: new Set(parts.map(([part]) => part as ReadPart)) }
}

/**
 * The view's name, in head.json: a device that reads another one than
 * last time starts over from the snapshot, and drops what it no longer may read.
 */
export function viewName(view: ReadView): string {
  return view.whole ? 'all' : [...view.parts].sort().join(' ')
}
