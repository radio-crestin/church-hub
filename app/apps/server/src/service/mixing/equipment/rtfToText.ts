/** A control word (\par, \cell2), an escaped byte (\'e9) or a control symbol (\*, \{). */
const RTF_WORD = /\\(?:([a-zA-Z]+)(-?\d+)? ?|'[0-9a-fA-F]{2}|[\s\S])/y
const SKIPPED = new Set([
  'fonttbl',
  'colortbl',
  'stylesheet',
  'info',
  'pgdsctbl',
  'listtable',
  'listoverridetable',
  'pict',
])
const BREAKS = new Set(['cell', 'row', 'par', 'line', 'tab'])

/** Plain text of an RTF document: header groups dropped, cell, row and paragraph ends become line breaks. */
export function rtfToText(rtf: string): string {
  const out: string[] = []
  let skipDepth: number | null = null
  let depth = 0
  let i = 0
  while (i < rtf.length) {
    const ch = rtf.charAt(i)
    if (ch === '{' || ch === '}') {
      depth += ch === '{' ? 1 : -1
      if (skipDepth !== null && depth < skipDepth) skipDepth = null
      i++
      continue
    }
    if (ch === '\\') {
      RTF_WORD.lastIndex = i
      const word = RTF_WORD.exec(rtf)
      // A lone backslash at the very end.
      if (!word) break
      const name = word[1] ?? ''
      if (skipDepth === null && (rtf[i + 1] === '*' || SKIPPED.has(name))) {
        skipDepth = depth
      } else if (skipDepth === null && BREAKS.has(name)) {
        out.push('\n')
      }
      i += word[0].length
      continue
    }
    if (skipDepth === null) out.push(ch)
    i++
  }
  return out.join('')
}
