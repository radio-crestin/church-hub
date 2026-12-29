import { randomBytes } from 'node:crypto'
import { count, eq, max } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { deviceSignIns, users } from '../../db/schema'
import { writeSoon } from '../../db/writeSoon'
import { hashToken } from '../users/hashToken'

/** Tokens made here, on a device's own page, start with it. */
const PREFIX = 'pag_'

/** How often a sign-in's last use is saved, at most. */
const LAST_USED_EVERY_MS = 60 * 60_000
const lastUseSaved = new Map<string, number>()

/**
 * A sign-in for a device on the direct link's page: it does all its user may,
 * but never opens a terminal, since someone posing as this computer could
 * change that page and take it.
 */
export function createDeviceSignIn(userId: number): string {
  const token = `${PREFIX}${randomBytes(32).toString('base64url')}`
  getDatabase()
    .insert(deviceSignIns)
    .values({ tokenHash: hashToken(token), userId, kind: 'device' })
    .run()
  return token
}

/** The user such a token, or one from before the encryption, signs in. */
export function deviceSignInUserId(token: string): number | null {
  const tokenHash = hashToken(token)
  const row = getDatabase()
    .select({ userId: deviceSignIns.userId })
    .from(deviceSignIns)
    .where(eq(deviceSignIns.tokenHash, tokenHash))
    .get()
  if (!row) return null
  const now = Date.now()
  if (now - (lastUseSaved.get(tokenHash) ?? 0) >= LAST_USED_EVERY_MS) {
    lastUseSaved.set(tokenHash, now)
    writeSoon(`device-sign-in-${tokenHash}`, () => {
      getDatabase()
        .update(deviceSignIns)
        .set({ lastUsedAt: new Date(now) })
        .where(eq(deviceSignIns.tokenHash, tokenHash))
        .run()
    })
  }
  return row.userId
}

/** Whether a token was handed out before the network was encrypted. */
export function isOldSignIn(token: string): boolean {
  return (
    getDatabase()
      .select({ kind: deviceSignIns.kind })
      .from(deviceSignIns)
      .where(eq(deviceSignIns.tokenHash, hashToken(token)))
      .get()?.kind === 'old'
  )
}

/** What Settings says of the codes and links from before the encryption. */
export interface OldSignIns {
  count: number
  /** Epoch ms one was last used; null: not since the update. */
  lastUsedAt: number | null
}

export function describeOldSignIns(): OldSignIns {
  const row = getDatabase()
    .select({ count: count(), lastUsedAt: max(deviceSignIns.lastUsedAt) })
    .from(deviceSignIns)
    .where(eq(deviceSignIns.kind, 'old'))
    .get()
  return {
    count: row?.count ?? 0,
    lastUsedAt: row?.lastUsedAt?.getTime() ?? null,
  }
}

/** The codes and links from before the encryption sign nobody in any more. */
export function removeOldSignIns(): void {
  getDatabase().delete(deviceSignIns).where(eq(deviceSignIns.kind, 'old')).run()
}

/** A user's code was made anew: every device signed in with the last one is out. */
export function removeUserSignIns(userId: number): void {
  getDatabase()
    .delete(deviceSignIns)
    .where(eq(deviceSignIns.userId, userId))
    .run()
}

/** Keeps a user's current token as one from before the encryption. */
export function keepAsOldSignIn(userId: number): void {
  const user = getDatabase()
    .select({ tokenHash: users.tokenHash })
    .from(users)
    .where(eq(users.id, userId))
    .get()
  if (!user) return
  getDatabase()
    .insert(deviceSignIns)
    .values({ tokenHash: user.tokenHash, userId, kind: 'old' })
    .onConflictDoNothing()
    .run()
}
