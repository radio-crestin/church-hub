/** A name as the console holds it: 12 characters at most. */
export function consoleName(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim()
  return clean.length <= 12 ? clean : clean.slice(0, 12).trimEnd()
}
