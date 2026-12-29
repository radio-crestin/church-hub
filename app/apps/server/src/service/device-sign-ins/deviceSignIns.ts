import { randomBytes } from 'node:crypto'
import { and, count, eq, inArray, max, sql } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { deviceSignIns, users } from '../../db/schema'
import { writeSoon } from '../../db/writeSoon'
import { hashToken } from '../users/hashToken'

/** Tokens made here, on a device's own page, start with it. */
const PREFIX = 'pag_'

/** How often a sign-in's last use is saved, at most. */
const LAST_USED_EVERY_MS = 60 * 60_000
const lastUseSaved = new Map<string, number>()

/** A device not seen for this long is signed out, as its cookie would be. */
const KEPT_MS = 365 * 24 * 60 * 60_000

/**
 * A sign-in for a device that came by what others may have: a page anyone on
 * the network could change, or a password that crossed it readable once. It
 * does all its user may, but never opens a terminal. It ends with what it came from: a code from
 * before the network was encrypted (`moved`), or an access link (`linkId`).
 */
export function createDeviceSignIn(
  userId: number,
  from: { kind?: 'moved' | 'device'; linkId?: string } = {},
): string {
  const { kind = 'device', linkId } = from
  const token = `${PREFIX}${randomBytes(32).toString('base64url')}`
  removeUnseen()
  getDatabase()
    .insert(deviceSignIns)
    .values({ tokenHash: hashToken(token), userId, kind, linkId })
    .run()
  return token
}

function removeUnseen(): void {
  const longAgo = Math.floor((Date.now() - KEPT_MS) / 1000)
  getDatabase()
    .delete(deviceSignIns)
    .where(
      and(
        eq(deviceSignIns.kind, 'device'),
        sql`coalesce(${deviceSignIns.lastUsedAt}, ${deviceSignIns.createdAt}) < ${longAgo}`,
      ),
    )
    .run()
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

/** Whether a sign-in is from before the network was encrypted. */
export function isOldSignIn(token: string): boolean {
  return (
    getDatabase()
      .select({ kind: deviceSignIns.kind })
      .from(deviceSignIns)
      .where(eq(deviceSignIns.tokenHash, hashToken(token)))
      .get()?.kind === 'old'
  )
}

/** A device signed out: its own sign-in ends (an old code stays, for others). */
export function removeDeviceSignIn(token: string): void {
  if (!token.startsWith(PREFIX)) return
  getDatabase()
    .delete(deviceSignIns)
    .where(eq(deviceSignIns.tokenHash, hashToken(token)))
    .run()
}

/** A device's own sign-in, which goes on as it is. */
export const isDeviceSignIn = (token: string): boolean =>
  token.startsWith(PREFIX)

/** The codes from before the encryption, and what devices got for them. */
const FROM_BEFORE = inArray(deviceSignIns.kind, ['old', 'moved'])

/** How many sign-ins go back to before the encryption, and their last use. */
export function describeSignInsFromBefore(): {
  count: number
  lastUsedAt: number | null
} {
  const row = getDatabase()
    .select({ count: count(), lastUsedAt: max(deviceSignIns.lastUsedAt) })
    .from(deviceSignIns)
    .where(FROM_BEFORE)
    .get()
  return {
    count: row?.count ?? 0,
    lastUsedAt: row?.lastUsedAt?.getTime() ?? null,
  }
}

/**
 * Nobody is signed in by a code from before the encryption any more, nor by
 * what a device got for one: whoever copied it could have done the same.
 */
export function removeSignInsFromBefore(): void {
  getDatabase().delete(deviceSignIns).where(FROM_BEFORE).run()
}

/** Access links were deleted: the devices they signed in are out. */
export function removeSignInsOfLinks(linkIds: string[]): void {
  getDatabase()
    .delete(deviceSignIns)
    .where(inArray(deviceSignIns.linkId, linkIds))
    .run()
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
