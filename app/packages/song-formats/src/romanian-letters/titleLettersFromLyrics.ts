import { type Letter, lettersOf } from './lettersOf'
import { toCommaBelow } from './toCommaBelow'
import { htmlToPlainText } from '../htmlToPlainText'

const ROMANIAN_LETTER = /[ăâîșțĂÂÎȘȚ]/
const DIGIT = /\d/
/** The song's number in its book, before its title: "002 - ". */
const NUMBER_PREFIX = /^\d+[a-z]?\s*[-.)]\s*/i

/** The lyrics' lines, each as its letters. */
function lyricLines(slides: string[]): Letter[][] {
  return slides.flatMap((html) =>
    toCommaBelow(htmlToPlainText(html))
      .split('\n')
      .map(lettersOf)
      .filter((line) => line.length > 0),
  )
}

/** Where a line's text starts: its first letter, or past its verse number. */
function lineStarts(line: Letter[]): number[] {
  const words = line.findIndex((letter) => !DIGIT.test(letter.char))
  return words > 0 && line[words]?.startsWord ? [0, words] : [0]
}

/** The first line's starts, and with `anyLine` every other line's too. */
function candidateStarts(lines: Letter[][], anyLine: boolean): number[] {
  const starts: number[] = []
  let offset = 0
  for (const line of anyLine ? lines : lines.slice(0, 1)) {
    starts.push(...lineStarts(line).map((start) => offset + start))
    offset += line.length
  }
  return starts
}

/** Whether the lyrics, from `start`, have the title's letters up to a word's end. */
function spellsAt(title: Letter[], lyrics: Letter[], start: number): boolean {
  const end = start + title.length
  if (end > lyrics.length || lyrics[end]?.startsWord === false) return false
  return title.every((letter, k) => letter.plain === lyrics[start + k]?.plain)
}

/** The title's letter with the lyrics' diacritic; one it has stays. */
function takeLetter(own: string, lyric: string): string {
  if (ROMANIAN_LETTER.test(own) || !ROMANIAN_LETTER.test(lyric)) return own
  return own === own.toLowerCase() ? lyric.toLowerCase() : lyric.toUpperCase()
}

/**
 * The title, with comma-below letters, spelt as the song's own lyrics spell
 * it: when, diacritics and punctuation aside, the title is how the first line
 * starts (or, for a title of two words or more, another line), its letters
 * take that line's ă â î ș ț. Nothing is guessed: a title the lyrics don't
 * spell, or spell without diacritics, keeps its letters.
 */
export function titleLettersFromLyrics(
  title: string,
  slides: string[],
): string {
  const own = toCommaBelow(title)
  const prefix = own.match(NUMBER_PREFIX)?.[0] ?? ''
  const chars = [...own.slice(prefix.length)]
  const letters = lettersOf(chars.join(''))
  if (letters.length === 0) return own
  const lines = lyricLines(slides)
  const lyrics = lines.flat()
  const words = letters.filter((letter) => letter.startsWord).length
  const start = candidateStarts(lines, words >= 2).find((candidate) =>
    spellsAt(letters, lyrics, candidate),
  )
  if (start === undefined) return own
  for (const [k, letter] of letters.entries()) {
    chars[letter.index] = takeLetter(letter.char, lyrics[start + k]?.char ?? '')
  }
  return prefix + chars.join('')
}
