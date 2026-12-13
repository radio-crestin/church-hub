import { jwtVerify } from 'jose'
import { appleKeys } from './appleKeys'

/** Apple sends booleans as booleans or as strings. */
const isTrue = (value: unknown) => value === true || value === 'true'

/**
 * The account behind an Apple identity token: signed by Apple (its JWKS),
 * issued by Apple for `clientId`, not expired, carrying the nonce this
 * sign-in sent, and a verified email (Apple puts it in every token, a Hide
 * My Email address included). Null when any of it fails.
 */
export async function verifyAppleIdToken(
  idToken: string,
  expected: { keysUrl: string; clientId: string; nonce: string }
): Promise<{ sub: string; email: string } | null> {
  try {
    const { payload } = await jwtVerify(idToken, appleKeys(expected.keysUrl), {
      issuer: 'https://appleid.apple.com',
      audience: expected.clientId,
      algorithms: ['RS256'],
    })
    const { sub, email, nonce, email_verified: verified } = payload as Record<string, unknown>
    if (nonce !== expected.nonce || !isTrue(verified)) return null
    if (typeof sub !== 'string' || !sub || typeof email !== 'string' || !email) return null
    return { sub, email: email.toLowerCase() }
  } catch {
    return null
  }
}
