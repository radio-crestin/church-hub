/** Whether a CSS `unicode-range` ("U+0-FF,U+1F??") has the character; null is every one. */
export function isInUnicodeRange(range: string | null, char: string): boolean {
  if (range === null) return true
  const point = char.codePointAt(0) as number
  return range.split(',').some((part) => {
    const [from, to = from] = part.trim().replace(/^U\+/i, '').split('-')
    return (
      point >= Number.parseInt(from.replaceAll('?', '0'), 16) &&
      point <= Number.parseInt(to.replaceAll('?', 'F'), 16)
    )
  })
}
