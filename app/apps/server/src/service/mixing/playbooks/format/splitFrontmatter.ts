import { FRONTMATTER } from '../constants'

export type FieldValue = string | string[]

/** The frontmatter's fields and the markdown after it. */
export function splitFrontmatter(markdown: string): {
  fields: Map<string, FieldValue>
  body: string
} {
  const match = FRONTMATTER.exec(markdown)
  if (!match) return { fields: new Map(), body: markdown }
  return {
    fields: parseFields(match[1] ?? ''),
    body: markdown.slice(match[0].length),
  }
}

/** The YAML subset playbooks use: `key: scalar`, `key: [a, b]` and `key:` followed by `- item` lines. */
function parseFields(text: string): Map<string, FieldValue> {
  const fields = new Map<string, FieldValue>()
  let listKey: string | null = null
  for (const line of text.split(/\r?\n/)) {
    const item = /^\s*-\s+(.*)$/.exec(line)
    const list = listKey ? fields.get(listKey) : undefined
    if (item && Array.isArray(list)) {
      list.push(unquote((item[1] ?? '').trim()))
      continue
    }
    const field = /^([\w-]+)\s*:\s*(.*)$/.exec(line)
    if (!field) continue
    const key = field[1] ?? ''
    const value = (field[2] ?? '').trim()
    if (value === '') {
      fields.set(key, [])
      listKey = key
    } else {
      listKey = null
      fields.set(
        key,
        value.startsWith('[') && value.endsWith(']')
          ? inlineList(value)
          : unquote(value),
      )
    }
  }
  return fields
}

function inlineList(value: string): string[] {
  return value
    .slice(1, -1)
    .split(',')
    .map((item) => unquote(item.trim()))
    .filter(Boolean)
}

/** A double-quoted YAML scalar JSON can read (only valid escapes). */
const JSON_STRING = /^"(?:[^"\\]|\\["\\/bfnrt]|\\u[0-9a-fA-F]{4})*"$/

function unquote(raw: string): string {
  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) {
    // An escape JSON doesn't know reads as the text between the quotes.
    return JSON_STRING.test(raw)
      ? (JSON.parse(raw) as string)
      : raw.slice(1, -1)
  }
  if (raw.length >= 2 && raw.startsWith("'") && raw.endsWith("'")) {
    return raw.slice(1, -1).replace(/''/g, "'")
  }
  return raw
}
