/** A short key of a page's source: the frame reloads only when it changes, not its data. */
export function sourceKey(page: { kind: string; source: string }): string {
  let hash = 0x811c9dc5
  for (const char of `${page.kind}\n${page.source}`) {
    hash ^= char.codePointAt(0) ?? 0
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}
