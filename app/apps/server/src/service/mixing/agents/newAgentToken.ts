/** A fresh agent token: `cha_` and 24 random bytes, base64url. */
export function newAgentToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return `cha_${Buffer.from(bytes).toString('base64url')}`
}
