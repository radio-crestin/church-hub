/** The words in the source that could be Tailwind classes, the way Tailwind's scanner reads any text. */
export function classCandidates(source: string): string[] {
  const words = source.match(/[\w:/.[\]()%#,'!@&>*=+-]+/g) ?? []
  const found = new Set<string>()
  for (const word of words) {
    const trimmed = word.replace(/^['"`]+|['"`,;]+$/g, '')
    if (/[a-z]/.test(trimmed) && trimmed.length <= 80) found.add(trimmed)
  }
  return [...found]
}
