/** 32 random bytes as hex, from the Web Crypto CSPRNG: a signing secret. */
export function generateWebhookSecret(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}
