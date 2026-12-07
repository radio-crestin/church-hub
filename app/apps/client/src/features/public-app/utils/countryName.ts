/** A country's name in the reader's language ("RO" → "Romania"), else its code. */
export function countryName(code: string, language: string): string {
  try {
    return (
      new Intl.DisplayNames([language, 'en'], { type: 'region' }).of(code) ??
      code
    )
  } catch {
    return code
  }
}
