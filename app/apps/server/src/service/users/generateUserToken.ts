/**
 * A new random login token (`usr_` + 24 random bytes, base64url). No
 * database access, so the start-up migrations seed accounts with it too.
 */
export function generateUserToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  const base64 = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
  return `usr_${base64}`
}
