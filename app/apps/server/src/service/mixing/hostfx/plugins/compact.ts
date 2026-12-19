/** Text folded for loose matching: lowercase letters and digits only. */
export function compact(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '')
}
