/** "a, b, c" or "(none)": what an error lists as the ids there are. */
export function knownIds(items: readonly { id: string }[]): string {
  return items.map((item) => item.id).join(', ') || '(none)'
}
