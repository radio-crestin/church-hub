import { importPKCS8, SignJWT } from 'jose'
import type { AppleSettings } from './appleSettings'

/**
 * The client secret Apple's token and revoke endpoints take: a JWT signed
 * (ES256) with the Sign in with Apple key, issued by the team for
 * `clientId` (the Services ID, or the bundle id for a native sign-in),
 * valid for `lifetime` (Apple takes up to six months).
 */
export async function appleClientSecret(
  settings: AppleSettings,
  clientId: string,
  lifetime = '5m'
): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: settings.keyId })
    .setIssuer(settings.teamId)
    .setSubject(clientId)
    .setAudience('https://appleid.apple.com')
    .setIssuedAt()
    .setExpirationTime(lifetime)
    .sign(await importPKCS8(settings.privateKey, 'ES256'))
}
