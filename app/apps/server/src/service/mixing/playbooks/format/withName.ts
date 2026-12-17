import { FRONTMATTER } from '../constants'

/** The markdown with its frontmatter `name` set to `name` (added when missing). */
export function withName(markdown: string, name: string): string {
  const match = FRONTMATTER.exec(markdown)
  if (!match) return `---\nname: ${name}\n---\n\n${markdown.trimStart()}`
  const lines = (match[1] ?? '').split(/\r?\n/)
  const at = lines.findIndex((line) => /^name\s*:/.test(line))
  if (at === -1) lines.unshift(`name: ${name}`)
  else lines[at] = `name: ${name}`
  return `---\n${lines.join('\n')}\n---\n${markdown.slice(match[0].length)}`
}
