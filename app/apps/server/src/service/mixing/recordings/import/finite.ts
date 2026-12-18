/** A number from a session file's text, or `fallback` when it isn't one. */
export function finite(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : fallback
}
