import { findPlaybook } from './findPlaybook'
import { parseValidPlaybook } from './parseValidPlaybook'
import type { PlaybookAuthor, PlaybookDetail } from './types'
import { writePlaybook } from './writePlaybook'
import { MixingInputError } from '../console/mixingErrors'

/** A new playbook, its id the frontmatter's name; refused when the id is taken. */
export function createPlaybook(
  markdown: string,
  author: PlaybookAuthor,
): PlaybookDetail {
  const { name } = parseValidPlaybook(markdown)
  if (findPlaybook(name)) {
    throw new MixingInputError(
      `A playbook "${name}" already exists; use update_playbook to change it`,
    )
  }
  return writePlaybook(name, markdown, author)
}
