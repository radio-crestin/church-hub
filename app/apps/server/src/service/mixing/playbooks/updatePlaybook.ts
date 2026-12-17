import { withName } from './format/withName'
import { getPlaybook } from './getPlaybook'
import { parseValidPlaybook } from './parseValidPlaybook'
import type { PlaybookAuthor, PlaybookDetail } from './types'
import { writePlaybook } from './writePlaybook'

/** Replaces a playbook's markdown (its name kept as the id). A built-in gets its customized copy. */
export function updatePlaybook(
  id: string,
  markdown: string,
  author: PlaybookAuthor,
): PlaybookDetail {
  getPlaybook(id)
  const named = withName(markdown, id)
  parseValidPlaybook(named)
  return writePlaybook(id, named, author)
}
