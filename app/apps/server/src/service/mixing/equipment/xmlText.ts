/** An element's text, its child tags dropped. */
export function xmlText(inner: string): string {
  return inner.replace(/<[^>]*>/g, '')
}
