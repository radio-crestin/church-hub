import { yamlScalar } from './yamlScalar'
import { FRONTMATTER } from '../constants'

/** The markdown with its frontmatter `title` replaced. */
export function withTitle(markdown: string, title: string): string {
  const match = FRONTMATTER.exec(markdown)
  if (!match) return markdown
  const lines = (match[1] ?? '')
    .split(/\r?\n/)
    .map((line) =>
      /^title\s*:/.test(line) ? `title: ${yamlScalar(title)}` : line,
    )
  return `---\n${lines.join('\n')}\n---\n${markdown.slice(match[0].length)}`
}
