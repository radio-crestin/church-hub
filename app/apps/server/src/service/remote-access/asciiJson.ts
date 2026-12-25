/**
 * JSON text with every other letter escaped, so its length is its size in
 * bytes: werift counts characters in and bytes out, and a channel's
 * `bufferedAmount` (channelDrained) would drift with each ă and ș.
 */
export const asciiJson = (json: string): string =>
  json.replace(
    /[\u0080-\uffff]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
