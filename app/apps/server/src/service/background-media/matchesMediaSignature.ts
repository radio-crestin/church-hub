/** How many leading bytes matchesMediaSignature needs. */
export const MEDIA_SIGNATURE_BYTES = 16

const ascii = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((char, i) => bytes[at + i] === char.charCodeAt(0))

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  signature.every((byte, i) => bytes[i] === byte)

/** Each accepted type's magic bytes (the backend checks the same: sniffMediaType). */
const SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  'image/jpeg': (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  'image/png': (bytes) =>
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/gif': (bytes) =>
    ascii(bytes, 0, 'GIF87a') || ascii(bytes, 0, 'GIF89a'),
  'image/webp': (bytes) => ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP'),
  'video/mp4': (bytes) => ascii(bytes, 4, 'ftyp'),
  'video/webm': (bytes) => startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]),
}

/** Whether a file's first bytes are what files of its declared type start with. */
export function matchesMediaSignature(
  mimeType: string,
  bytes: Uint8Array,
): boolean {
  return SIGNATURES[mimeType]?.(bytes) ?? false
}
