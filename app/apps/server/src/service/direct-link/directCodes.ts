import { randomBytes } from 'node:crypto'

import { getUserById } from '../users'

/** A code on the computer's screen lasts while someone could be scanning it. */
const LASTS_MS = 10 * 60_000
const PREFIX = 'cod_'

const codes = new Map<string, { userId: number; madeAt: number }>()

function forgetOld() {
  for (const [code, { madeAt }] of codes) {
    if (Date.now() - madeAt > LASTS_MS) codes.delete(code)
  }
}

/**
 * A code that signs a device on the church network in as a user, with no
 * internet: it opens the direct link's page, where someone could read it off
 * the page they changed, so it is short-lived and never the user's own.
 */
export function makeDirectCode(userId: number): {
  code: string
  expiresAt: number
} {
  forgetOld()
  const code = `${PREFIX}${randomBytes(24).toString('base64url')}`
  codes.set(code, { userId, madeAt: Date.now() })
  return { code, expiresAt: Date.now() + LASTS_MS }
}

/** The user a code signs in, while it lasts; several phones may scan it. */
export function directCodeUserId(code: string): number | null {
  if (!code.startsWith(PREFIX)) return null
  forgetOld()
  const userId = codes.get(code)?.userId
  return userId !== undefined && getUserById(userId)?.isActive ? userId : null
}
