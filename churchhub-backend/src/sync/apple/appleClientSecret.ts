import { importPKCS8, SignJWT } from 'jose'
import type { AppleSettings } from './appleSettings'

/** Apple takes a client secret for up to six months; ours lives minutes. */
const LIFETIME = '5m'

/**
 * The client secret Apple's token and revoke endpoints take: a JWT signed
 * (ES256) with the Sign in with Apple key, issued by the team for
 * `clientId` (the Services ID, or the bundle id for a native sign-in).
 */
export async function appleClientSecret(
  settings: AppleSettings,
  clientId: string
): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: settings.keyId })
    .setIssuer(settings.teamId)
    .setSubject(clientId)
    .setAudience('https://appleid.apple.com')
    .setIssuedAt()
    .setExpirationTime(LIFETIME)
    .sign(await importPKCS8(settings.privateKey, 'ES256'))
}
