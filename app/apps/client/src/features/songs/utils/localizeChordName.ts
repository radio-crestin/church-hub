/**
 * Maps English chord root notes to Romanian solfège notation.
 * English: C  D  E  F  G  A  B
 * Romanian: Do Re Mi Fa Sol La Si
 */
const EN_TO_RO: Record<string, string> = {
  C: 'Do',
  D: 'Re',
  E: 'Mi',
  F: 'Fa',
  G: 'Sol',
  A: 'La',
  B: 'Si',
}

const RO_TO_EN: Record<string, string> = {
  Do: 'C',
  Re: 'D',
  Mi: 'E',
  Fa: 'F',
  Sol: 'G',
  La: 'A',
  Si: 'B',
}

/** One side of a chord ("Am7", or the bass "E") with its note in solfège. */
function localizeNote(part: string): string {
  // Match the root note (with optional # or b)
  const match = part.match(/^([A-G])(#|b)?(.*)$/)
  if (!match) return part

  const [, root, accidental = '', suffix] = match
  return `${EN_TO_RO[root]}${accidental}${suffix}`
}

/** One side of a chord ("Lam7", or the bass "Mi") with its note as a letter. */
function deLocalizeNote(part: string): string {
  // Try each Romanian root (longest first to match "Sol" before "Si")
  const roots = Object.keys(RO_TO_EN).sort((a, b) => b.length - a.length)
  const roRoot = roots.find((root) => part.startsWith(root))
  return roRoot ? `${RO_TO_EN[roRoot]}${part.slice(roRoot.length)}` : part
}

/**
 * Localizes a chord name for display based on the current language.
 * Chords are stored in English notation (C, D, E...) and translated
 * to solfège (Do, Re, Mi...) for Romanian, the bass of a slash chord too.
 *
 * Examples (ro):
 *   "Am"   -> "Lam"
 *   "C#m7" -> "Do#m7"
 *   "Bb"   -> "Sib"
 *   "Gsus4" -> "Solsus4"
 *   "G/B"  -> "Sol/Si"
 */
export function localizeChordName(chord: string, language: string): string {
  if (language !== 'ro') return chord
  return chord.split('/').map(localizeNote).join('/')
}

/**
 * Converts a localized (Romanian) chord name back to English notation for storage.
 *
 * Examples:
 *   "Lam"     -> "Am"
 *   "Do#m7"   -> "C#m7"
 *   "Solsus4" -> "Gsus4"
 *   "Sol/Si"  -> "G/B"
 */
export function deLocalizeChordName(chord: string, language: string): string {
  if (language !== 'ro') return chord
  return chord.split('/').map(deLocalizeNote).join('/')
}
