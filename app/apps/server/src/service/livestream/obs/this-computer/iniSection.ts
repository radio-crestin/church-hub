const SECTION = /^\s*\[([^\]]*)\]\s*$/

/** The lines of `[section]`: from the one after its name to the next section or the end; null when it isn't there. */
function linesOf(lines: string[], section: string) {
  const name = lines.findIndex((line) => SECTION.exec(line)?.[1] === section)
  if (name < 0) return null
  const next = lines.findIndex((line, i) => i > name && SECTION.test(line))
  return { from: name + 1, to: next < 0 ? lines.length : next }
}

/** OBS writes a backslash as `\\` and a line's end as `\n`. */
const read = (value: string) =>
  value.replace(/\\([\\nr])/g, (_, char: string) =>
    char === 'n' ? '\n' : char === 'r' ? '\r' : '\\',
  )
const written = (value: string) =>
  value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll('\r', '\\r')

/** The values of one section of an OBS settings file. */
export function readIniSection(
  text: string,
  section: string,
): Record<string, string> {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const found = linesOf(lines, section)
  if (!found) return {}
  return Object.fromEntries(
    lines.slice(found.from, found.to).flatMap((line) => {
      const equals = line.indexOf('=')
      if (equals < 0) return []
      return [[line.slice(0, equals).trim(), read(line.slice(equals + 1))]]
    }),
  )
}

/** The file with these values of one section set and all the rest, its line ends too, as it was. */
export function withIniValues(
  text: string,
  section: string,
  values: Record<string, string>,
): string {
  const end = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  if (!linesOf(lines, section)) {
    if (lines.at(-1) === '') lines.pop()
    lines.push(`[${section}]`, '')
  }
  for (const [key, value] of Object.entries(values)) {
    const { from, to } = linesOf(lines, section) as { from: number; to: number }
    const line = `${key}=${written(value)}`
    const at = lines.findIndex(
      (l, i) => i >= from && i < to && l.split('=')[0]?.trim() === key,
    )
    if (at < 0) lines.splice(from, 0, line)
    else lines[at] = line
  }
  return lines.join(end)
}
