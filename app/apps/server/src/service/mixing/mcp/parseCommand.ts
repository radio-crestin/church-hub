/** One command of mixing know-how, from its markdown (frontmatter, then the body with `$ARGUMENTS`). */
export interface KnowHowPrompt {
  name: string
  description: string
  argumentHint: string | null
  body: string
}

const unquote = (value: string) => value.trim().replace(/^(['"])(.*)\1$/, '$2')

/** Parses a command file: `description:` and `argument-hint:` in the frontmatter, the rest is the prompt. */
export function parseCommand(name: string, markdown: string): KnowHowPrompt {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  const fields = new Map<string, string>()
  for (const line of (match?.[1] ?? '').split(/\r?\n/)) {
    const colon = line.indexOf(':')
    if (colon > 0) {
      fields.set(line.slice(0, colon).trim(), unquote(line.slice(colon + 1)))
    }
  }
  const description = fields.get('description')
  if (!description)
    throw new Error(`Know-how command ${name} has no description`)
  return {
    name,
    description,
    argumentHint: fields.get('argument-hint') || null,
    body: (match?.[2] ?? markdown).trim(),
  }
}
