/** "cart", "carte": what hymn-book files are called besides their number. */
const NOT_A_TITLE = /^(cart(e|ea)?|midi?|imn|cantare[a]?|track|pista|song)?$/
/** "S719", "T175": an archive's own mark at the end of a name. */
const ARCHIVE_MARK = /\.[a-z]\d+$/i

export interface FileNameParts {
  /** The number the name starts with: a song's number in its songbook. */
  number: number | null
  /** What the name says besides it, ready to compare; null when nothing. */
  title: string | null
}

/** A title as compared: lower case, no diacritics, words apart by a space. */
export function comparableTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** "001cart.mid" is number 1; "019 - La masa Ta.mp3" number 19, "la masa ta". */
export function readFileName(filename: string): FileNameParts {
  const name = filename.replace(/\.[^.]+$/, '').replace(ARCHIVE_MARK, '')
  const numbered = name.match(/^\s*0*(\d{1,4})(?!\d)(.*)$/)
  const title = comparableTitle(numbered?.[2] ?? name)
  return {
    number: numbered ? Number(numbered[1]) : null,
    title: NOT_A_TITLE.test(title) || title.length < 3 ? null : title,
  }
}
