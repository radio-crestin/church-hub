/** A socket URL fit to show or log: its token hidden. */
export function withoutToken(url: string): string {
  return url.replace(/([?&]token=)[^&]+/, '$1…')
}
