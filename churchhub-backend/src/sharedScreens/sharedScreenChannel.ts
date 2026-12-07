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

/** The channel a publish key opens: "v1" + base64url(SHA-256(key)). */
export async function sharedScreenChannel(publishKey: string): Promise<string> {
  return `v1${await sha256Base64Url(publishKey)}`
}

/** A blob's id: its text's SHA-256, base64url, cut to 32 characters. */
export async function blobHash(text: string): Promise<string> {
  return (await sha256Base64Url(text)).slice(0, 32)
}
