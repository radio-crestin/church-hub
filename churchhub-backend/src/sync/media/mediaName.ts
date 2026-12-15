/** The longest name a gallery file keeps. */
const MAX_LENGTH = 120

/**
 * A file's name as the gallery shows it ("Botez 2026.jpg"): no folders, no
 * control characters, spaces collapsed, at most 120 characters; undefined
 * when nothing is left. The same cleaning as the church PC's.
 */
export function mediaName(raw: string): string | undefined {
  const name = (raw.split(/[/\\]/).pop() ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return name ? [...name].slice(0, MAX_LENGTH).join('') : undefined
}
