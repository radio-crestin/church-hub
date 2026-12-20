/** An element's text, its child tags dropped. The XML passed requireSafeXml,
 * so a `<` only opens a tag: any left over after the tags go is dropped too,
 * so no markup survives in the text. */
export function xmlText(inner: string): string {
  return inner.replace(/<[^>]*>/g, '').replace(/</g, '')
}
