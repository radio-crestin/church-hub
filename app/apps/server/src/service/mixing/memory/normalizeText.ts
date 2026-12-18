/** A text's non-blank lines, trimmed: what "the same text" compares. */
export function normalizeText(text: string): string {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}
