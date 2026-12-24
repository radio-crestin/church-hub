/** "Refren:", "Cor", "R:", "Chorus": a refrain's heading, not sung. */
const HEADING =
  /^\s*(?:refren|cor|chorus|refrain|r|strof[aă]|vers(?:e|ul)?)\s*\d*\s*[:.]?\s*$/i
/** "Refren: Laudă…": the heading on its first sung line. */
const HEADING_BEFORE = /^\s*(?:refren|chorus|refrain|r)\s*\d*\s*:\s*/i
const AMEN = /^\s*amin\s*[!.]*\s*$/i
const BIS = /[([]?\b(?:bis|x\s?2|2\s?x)\b[)\]]?\.?/gi
const REPEAT_OPEN = /\/:|\|:|\/\//
const REPEAT_CLOSE = /:\/|:\||\/\//
const REPEAT_MARKS = /\/:|:\/|\|:|:\||\/\//g

/** How a "Bis" may be sung: the whole slide again, or only one half of it. */
export type BisReading = 'all' | 'end' | 'start' | 'none'
export const BIS_READINGS: BisReading[] = ['all', 'end', 'start', 'none']

export function hasBis(text: string): boolean {
  return text.search(BIS) !== -1
}

export function isRefrain(slide: {
  label: string | null
  text: string
}): boolean {
  if (slide.label?.startsWith('C')) return true
  const [first = ''] = slide.text.split('\n')
  return /^\s*(refren|cor|chorus|refrain|r)\b\s*\d*\s*:?/i.test(first)
    ? HEADING.test(first) || HEADING_BEFORE.test(first)
    : false
}

function repeatBis(lines: string[], reading: BisReading): string[] {
  const half = lines.length >> 1
  if (reading === 'all') return [...lines, ...lines]
  if (reading === 'end') return [...lines, ...lines.slice(half)]
  if (reading === 'start') return [...lines.slice(0, half), ...lines]
  return lines
}

/** The lines between "/:" and ":/" twice. */
function repeatMarked(lines: string[]): string[] {
  const sung: string[] = []
  let from: number | null = null
  for (const line of lines) {
    if (from === null && REPEAT_OPEN.test(line)) from = sung.length
    sung.push(line.replace(REPEAT_MARKS, ' '))
    const afterOpen = line.replace(REPEAT_OPEN, ' ')
    if (from !== null && REPEAT_CLOSE.test(afterOpen)) {
      sung.push(...sung.slice(from))
      from = null
    }
  }
  return sung
}

/**
 * A slide's lines as they are sung: without headings and a closing "Amin",
 * and with what "/: :/" or "Bis" marks sung twice.
 */
export function sungLines(text: string, reading: BisReading = 'all'): string[] {
  const lines = text
    .split('\n')
    .filter((line) => !HEADING.test(line) && !AMEN.test(line))
    .map((line) => line.replace(HEADING_BEFORE, ''))
  const sung = hasBis(text)
    ? repeatBis(
        lines.map((line) => line.replace(BIS, ' ')),
        reading,
      )
    : repeatMarked(lines)
  return sung.filter((line) => /\p{L}/u.test(line))
}
