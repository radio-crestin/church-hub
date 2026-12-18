export interface XmlElement {
  /** The opening tag with its attributes. */
  open: string
  /** What is between the opening and the closing tag ('' when self-closing). */
  inner: string
}

/**
 * The elements of a tag (any namespace prefix: `table:table-row`, `x:row`
 * or `row`) in a piece of XML, in order and not nested. Scanned with indexOf,
 * so a malformed file costs linear time.
 */
export function xmlElements(xml: string, tag: string): XmlElement[] {
  const opening = new RegExp(`<((?:[\\w.-]+:)?)${tag}(?=[\\s/>])`, 'g')
  const elements: XmlElement[] = []
  let match = opening.exec(xml)
  while (match) {
    const tagEnd = xml.indexOf('>', match.index)
    if (tagEnd === -1) break
    const open = xml.slice(match.index, tagEnd + 1)
    if (open.endsWith('/>')) {
      elements.push({ open, inner: '' })
      opening.lastIndex = tagEnd + 1
    } else {
      const closing = `</${match[1]}${tag}>`
      const end = xml.indexOf(closing, tagEnd + 1)
      if (end === -1) break
      elements.push({ open, inner: xml.slice(tagEnd + 1, end) })
      opening.lastIndex = end + closing.length
    }
    match = opening.exec(xml)
  }
  return elements
}
