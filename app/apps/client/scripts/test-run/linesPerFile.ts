/**
 * The lines of a `--test-list` by the spec file they name: a file whose whole
 * spec is listed keeps that line alone, or its tests would be listed twice.
 */
export function linesPerFile(lines: string[]): Map<string, string[]> {
  const byFile = new Map<string, string[]>()
  for (const line of lines) {
    const file = line.split(' › ')[0] as string
    const known = byFile.get(file) ?? []
    if (known.includes(file)) continue
    byFile.set(file, line === file ? [file] : [...known, line])
  }
  return byFile
}
