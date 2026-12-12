import { removeXmlTags } from './removeXmlTags'

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[\da-f]+|#\d+|[a-z]+);/gi,
    (entity, name: string) => {
      if (name[0] !== '#') return NAMED_ENTITIES[name.toLowerCase()] ?? entity
      const code =
        name[1] === 'x' || name[1] === 'X'
          ? Number.parseInt(name.slice(2), 16)
          : Number.parseInt(name.slice(1), 10)
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity
    },
  )
}

/**
 * Slide HTML as plain text: line breaks kept, tags dropped, entities read,
 * no `<` or `>` (YouTube refuses them; WebVTT would read them as markup).
 */
export function toPlainText(html: string): string {
  return decodeEntities(
    removeXmlTags(html.replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n')),
  )
    .replace(/[<>]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
