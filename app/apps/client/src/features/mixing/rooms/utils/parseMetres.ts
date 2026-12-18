/** A typed number ("3,5" or "3.5"), or null when it isn't one. */
export function parseMetres(text: string): number | null {
  const value = Number.parseFloat(text.trim().replace(',', '.'))
  return Number.isFinite(value) ? value : null
}
