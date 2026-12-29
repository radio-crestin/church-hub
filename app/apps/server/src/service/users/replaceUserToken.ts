import { eq, sql } from 'drizzle-orm'

import { generateUserToken } from './generateUserToken'
import { hashToken } from './hashToken'
import { getDatabase } from '../../db'
import { users } from '../../db/schema'
import { sealSecret, secretPlaces } from '../secret-store'

/** Gives a user a new sign-in token, and returns it. */
export function replaceUserToken(id: number): string {
  const token = generateUserToken()
  const tokenHash = hashToken(token)
  getDatabase()
    .update(users)
    .set({
      // Kept, sealed, so the user's code can be shown again.
      token: sealSecret(token, secretPlaces.userToken(tokenHash)),
      tokenHash,
      updatedAt: sql`(unixepoch())` as unknown as Date,
    })
    .where(eq(users.id, id))
    .run()
  return token
}
