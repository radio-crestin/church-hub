/**
 * A diff value as a person reads it: a group bitmask ("%00000101", the
 * rightmost bit group 1) becomes the groups it holds ("1, 3"), or "—".
 */
export function readableValue(value: string): string {
  if (!/^%[01]+$/.test(value)) return value
  const groups = [...value.slice(1)]
    .reverse()
    .flatMap((bit, i) => (bit === '1' ? [i + 1] : []))
  return groups.length ? groups.join(', ') : '—'
}
