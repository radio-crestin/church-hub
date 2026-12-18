import { normalizeText } from './normalizeText'

/** FNV-1a of the normalised text, 8 hex digits. */
export function textHash(text: string): string {
  let hash = 0x811c9dc5
  for (const char of normalizeText(text)) {
    hash ^= char.codePointAt(0) ?? 0
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}
