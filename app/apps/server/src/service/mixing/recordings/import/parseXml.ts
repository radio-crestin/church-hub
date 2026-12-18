import type { XmlNode } from './xmlNodes'

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
}

function decode(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, name: string) => {
      if (name[0] === '#') {
        const code =
          name[1] === 'x' || name[1] === 'X'
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10)
        return Number.isFinite(code) && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole
      }
      return ENTITIES[name] ?? whole
    },
  )
}

const ATTRIBUTE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

/**
 * The root element of an XML document (Ableton sets, Tracktion edits): elements and their attributes only. Text,
 * comments, CDATA, the declaration and processing instructions are skipped.
 */
export function parseXml(text: string): XmlNode {
  const root: XmlNode = { name: '', attrs: {}, children: [] }
  const stack: XmlNode[] = [root]
  let i = text.indexOf('<')
  while (i >= 0 && i < text.length) {
    if (text.startsWith('<!--', i)) {
      i = text.indexOf('-->', i + 4)
      i = i < 0 ? -1 : text.indexOf('<', i + 3)
      continue
    }
    if (text.startsWith('<![CDATA[', i)) {
      i = text.indexOf(']]>', i + 9)
      i = i < 0 ? -1 : text.indexOf('<', i + 3)
      continue
    }
    if (text[i + 1] === '?' || text[i + 1] === '!') {
      i = text.indexOf('>', i + 2)
      i = i < 0 ? -1 : text.indexOf('<', i + 1)
      continue
    }
    const end = tagEnd(text, i + 1)
    if (end < 0) throw new Error('unclosed tag')
    const tag = text.slice(i + 1, end)
    if (tag[0] === '/') {
      if (stack.length > 1) stack.pop()
    } else {
      const selfClosing = tag.endsWith('/')
      const body = selfClosing ? tag.slice(0, -1) : tag
      const nameEnd = body.search(/[\s/]|$/)
      const node: XmlNode = {
        name: body.slice(0, nameEnd),
        attrs: {},
        children: [],
      }
      for (const m of body.slice(nameEnd).matchAll(ATTRIBUTE)) {
        node.attrs[m[1] as string] = decode(m[2] ?? m[3] ?? '')
      }
      ;(stack.at(-1) as XmlNode).children.push(node)
      if (!selfClosing) stack.push(node)
    }
    i = text.indexOf('<', end + 1)
  }
  const first = root.children[0]
  if (!first) throw new Error('no XML in it')
  return first
}

/** The `>` that closes a tag, skipping those inside quoted attribute values. */
function tagEnd(text: string, from: number): number {
  let quote = ''
  for (let i = from; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === quote) quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (c === '>') return i
  }
  return -1
}
