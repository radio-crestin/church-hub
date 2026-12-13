/** A letter or digit of a text, and its plain lower-case form. */
export interface Letter {
  /** Its position among the text's characters (code points). */
  index: number
  char: string
  plain: string
  startsWord: boolean
}

const LETTER = /[\p{L}\p{Nd}]/u

const plainLetter = (char: string) =>
  char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The letters and digits of a text: its spaces and punctuation left out. */
export function lettersOf(text: string): Letter[] {
  const letters: Letter[] = []
  let inWord = false
  for (const [index, char] of [...text].entries()) {
    const isLetter = LETTER.test(char)
    if (isLetter) {
      letters.push({
        index,
        char,
        plain: plainLetter(char),
        startsWord: !inWord,
      })
    }
    inWord = isLetter
  }
  return letters
}
