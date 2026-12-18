import { builtinPlaybook } from './builtinPlaybook'
import { getPlaybook } from './getPlaybook'
import { playbookHash } from './playbookHash'
import { readStoredPlaybook } from './readStoredPlaybooks'
import type { PlaybookAuthor, PlaybookDetail } from './types'
import { upsertStoredPlaybook } from './upsertStoredPlaybook'

/**
 * Saves a playbook's markdown. Writing a built-in for the first time makes the
 * customized copy, remembering which built-in version it started from.
 */
export function writePlaybook(
  id: string,
  markdown: string,
  author: PlaybookAuthor,
): PlaybookDetail {
  const stored = readStoredPlaybook(id)
  const builtin = builtinPlaybook(id)
  upsertStoredPlaybook({
    id,
    markdown: markdown.endsWith('\n') ? markdown : `${markdown}\n`,
    builtinBase: stored
      ? stored.builtinBase
      : builtin === null
        ? null
        : playbookHash(builtin),
    author,
  })
  return getPlaybook(id)
}
