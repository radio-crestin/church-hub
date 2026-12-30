import { eq } from 'drizzle-orm'

import { generateUserToken } from './generateUserToken'
import { hashToken } from './hashToken'
import { getDatabase } from '../../db'
import { users } from '../../db/schema'
import { sealSecret, secretPlaces } from '../secret-store'

/**
 * Gives a user a new sign-in token, and returns it. The account isn't dated:
 * its token is this computer's alone, and an account that looks edited is
 * left out of what an update grants the default ones.
 */
export function replaceUserToken(id: number): string {
  const token = generateUserToken()
  const tokenHash = hashToken(token)
  getDatabase()
    .update(users)
    .set({
      // Kept, sealed, so the user's code can be shown again.
      token: sealSecret(token, secretPlaces.userToken(tokenHash)),
      tokenHash,
    })
    .where(eq(users.id, id))
    .run()
  return token
}
