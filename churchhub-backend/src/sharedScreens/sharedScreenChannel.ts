const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/** SHA-256 of `text`, base64url. */
export async function sha256Base64Url(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return toBase64Url(new Uint8Array(digest))
}

/** A channel id's form: "v1" (the first links) or "v2" (the short ones). */
export type ChannelForm = 'v1' | 'v2'

/**
 * The channel a publish key opens, in `form`: "v1" + base64url(SHA-256(key)),
 * or "v2" + its first 22 characters (CHANNEL_PATTERN).
 */
export async function sharedScreenChannel(publishKey: string, form: ChannelForm): Promise<string> {
  const hash = await sha256Base64Url(publishKey)
  return form === 'v2' ? `v2${hash.slice(0, 22)}` : `v1${hash}`
}

/** A blob's id: its text's SHA-256, base64url, cut to 32 characters. */
export async function blobHash(text: string): Promise<string> {
  return (await sha256Base64Url(text)).slice(0, 32)
}
