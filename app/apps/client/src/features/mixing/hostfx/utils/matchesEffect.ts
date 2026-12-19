/** Whether an effect matches what was typed: every word in its name, kind, uses or vendor. */
export function matchesEffect(
  query: string,
  fields: (string | undefined)[],
): boolean {
  const haystack = fields.filter(Boolean).join(' ').toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word))
}
