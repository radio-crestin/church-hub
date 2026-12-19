import { checkPlaybookId } from './checkPlaybookId'
import { findPlaybook } from './findPlaybook'
import { withName } from './format/withName'
import { withTitle } from './format/withTitle'
import { getPlaybook } from './getPlaybook'
import type { PlaybookAuthor, PlaybookDetail } from './types'
import { writePlaybook } from './writePlaybook'
import { MixingInputError } from '../console/mixingErrors'

/** A user's copy under a new id (default `<id>-copy`, `-copy-2`…) and title (default "<title> (copy)"). */
export function duplicatePlaybook(
  id: string,
  author: PlaybookAuthor,
  newId?: string,
  newTitle?: string,
): PlaybookDetail {
  const source = getPlaybook(id)
  const targetId = newId ? checkPlaybookId(newId) : freeId(`${id}-copy`)
  if (findPlaybook(targetId)) {
    throw new MixingInputError(`A playbook "${targetId}" already exists`)
  }
  const markdown = withTitle(
    withName(source.markdown, targetId),
    newTitle ?? `${source.title} (copy)`,
  )
  return writePlaybook(targetId, markdown, author)
}

function freeId(base: string): string {
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`
    if (!findPlaybook(id)) return id
  }
}
