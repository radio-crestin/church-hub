import { sanitizeFilename } from '@church-hub/song-formats'

/** Names Windows keeps for devices, whatever the extension. */
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i
/** Room for the extension within the 255 bytes a file name may take. */
const MAX_BYTES = 200

function cutToBytes(name: string): string {
  const encoder = new TextEncoder()
  let cut = name
  while (encoder.encode(cut).length > MAX_BYTES) cut = cut.slice(0, -1)
  return cut
}

/**
 * A folder or file name (without extension) for a library export that every
 * OS writes as is: no control characters, no trailing dots or spaces (which
 * Windows drops), no device name, at most 200 bytes; `fallback` when nothing
 * is left.
 */
export function folderEntryName(name: string, fallback: string): string {
  const safe = cutToBytes(
    sanitizeFilename(name)
      .replace(/\p{Cc}/gu, '')
      .replace(/[. ]+$/, ''),
  ).replace(/[. ]+$/, '')
  if (safe === '' || /^\.+$/.test(safe)) return fallback
  return RESERVED.test(safe) ? `${safe}_` : safe
}
