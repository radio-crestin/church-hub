/** An element's text, its child tags dropped: only what lies outside `<…>`
 * is kept, so no markup survives, even from a tag left unclosed. */
export function xmlText(inner: string): string {
  let text = ''
  let inTag = false
  for (const char of inner) {
    if (char === '<') inTag = true
    else if (inTag) inTag = char !== '>'
    else text += char
  }
  return text
}
