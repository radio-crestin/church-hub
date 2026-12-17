const PROBE = new TextEncoder().encode('church-hub chat key probe')

/**
 * Whether two CryptoKeys are the same generation's bytes: a probe sealed
 * with `held` (a browser's can't be read out) opens with `given`.
 */
export async function sameChatKey(
  held: CryptoKey,
  given: CryptoKey,
): Promise<boolean> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    held,
    PROBE,
  )
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv }, given, sealed).then(
    () => true,
    () => false,
  )
}
