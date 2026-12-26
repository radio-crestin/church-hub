/** A verse's first words; past a line that only names it ("Refren:"). */
export function verseFirstLine(text: string): string {
  const [first = '', second] = text.split('\n')
  return second && /^\S+( \d+)?:$/.test(first.trim())
    ? `${first} ${second}`
    : first
}
