/** A source given as a URL ("https://…", any scheme), not a file path. */
export function isUrl(source: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(source.trim())
}
