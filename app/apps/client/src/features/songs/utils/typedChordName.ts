import { isChordName } from './isChordName'

const RO_ROOTS: [string, string][] = [
  ['sol', 'G'],
  ['do', 'C'],
  ['re', 'D'],
  ['mi', 'E'],
  ['fa', 'F'],
  ['la', 'A'],
  ['si', 'B'],
]

/** One side of a chord ("lam7", "mi") with its note as a capital letter. */
function withNoteLetter(part: string, language: string): string {
  if (language === 'ro') {
    const lower = part.toLowerCase()
    const ro = RO_ROOTS.find(([root]) => lower.startsWith(root))
    if (ro) return ro[1] + part.slice(ro[0].length)
  }
  return part.charAt(0).toUpperCase() + part.slice(1)
}

/**
 * The chord a user typed, as the songs store it, or null when it is not one:
 * spaces dropped, the notes capitalised ("am" → "Am", "c/e" → "C/E"), and in
 * Romanian a solfège note in any case read as its letter ("lam7" → "Am7").
 *
 * Examples:
 *   ("asus", "en")     -> "Asus"
 *   ("Do/Mi", "ro")    -> "C/E"
 *   ("hello", "en")    -> null
 */
export function typedChordName(text: string, language: string): string | null {
  const chord = text
    .replace(/\s+/g, '')
    .split('/')
    .map((part) => withNoteLetter(part, language))
    .join('/')
  return isChordName(chord) ? chord : null
}
