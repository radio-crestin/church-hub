/** The longest name a gallery file keeps. */
export const MEDIA_NAME_MAX_LENGTH = 120

/**
 * A file name as the gallery shows it: no folders ("C:\\Poze\\a.jpg" is
 * "a.jpg"), no control characters, spaces collapsed, at most 120
 * characters. Null when nothing is left.
 */
export function sanitizeMediaName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const name = (raw.split(/[/\\]/).pop() ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return name ? [...name].slice(0, MEDIA_NAME_MAX_LENGTH).join('') : null
}
