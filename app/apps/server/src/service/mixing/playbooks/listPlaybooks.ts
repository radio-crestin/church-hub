import { BUILTIN_PLAYBOOKS } from './builtinPlaybooks'
import { readStoredPlaybooks } from './readStoredPlaybooks'
import { toPlaybookDetail } from './toPlaybookDetail'
import { toPlaybookSummary } from './toPlaybookSummary'
import type { PlaybookSummary } from './types'

/** Every playbook, built-in, customized and the user's own, by title. */
export function listPlaybooks(): PlaybookSummary[] {
  const stored = new Map(readStoredPlaybooks().map((p) => [p.id, p]))
  const ids = new Set([...BUILTIN_PLAYBOOKS.keys(), ...stored.keys()])
  return [...ids]
    .flatMap((id) => {
      const detail = toPlaybookDetail(
        id,
        stored.get(id) ?? null,
        BUILTIN_PLAYBOOKS.get(id) ?? null,
      )
      return detail ? [toPlaybookSummary(detail)] : []
    })
    .sort((a, b) => a.title.localeCompare(b.title))
}
