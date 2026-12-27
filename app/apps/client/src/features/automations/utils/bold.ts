/** Control characters no name holds: they carry the bold parts of a sentence through the translations. */
const START = '\u0002'
const END = '\u0003'

/** Marks a name within a sentence, for `RichText` to draw it bold. */
export const bold = (text: string) => `${START}${text}${END}`

/** The sentence without its marks: for a label, a screen reader, a search. */
export const plain = (sentence: string) =>
  sentence.replaceAll(START, '').replaceAll(END, '')

/** The sentence in its parts, bold ones marked. */
export function boldParts(sentence: string): { text: string; bold: boolean }[] {
  return sentence
    .split(START)
    .flatMap((piece, index) => {
      if (index === 0) return [{ text: piece, bold: false }]
      const [name = '', rest = ''] = piece.split(END)
      return [
        { text: name, bold: true },
        { text: rest, bold: false },
      ]
    })
    .filter((part) => part.text !== '')
}
