/** A full path in a terminal line: `/…`, `~/…` or `C:\…`, up to a space, a quote or a bracket. */
const PATH = /(?:^|[\s'"(])((?:\/|~\/|[A-Za-z]:\\)[^\s'"()<>]+[^\s'"()<>.,:;])/g

export interface PathMatch {
  path: string
  /** Where it starts in the line (0-based). */
  start: number
}

/** The paths a terminal line holds (AI Mixing's file-path link provider). */
export function findPaths(line: string): PathMatch[] {
  const found: PathMatch[] = []
  for (const match of line.matchAll(PATH)) {
    const path = match[1]
    if (!path || match.index === undefined) continue
    found.push({ path, start: match.index + match[0].indexOf(path) })
  }
  return found
}
