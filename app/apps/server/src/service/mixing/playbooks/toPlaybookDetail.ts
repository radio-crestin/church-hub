import { parsePlaybook } from './format/parsePlaybook'
import { playbookHash } from './playbookHash'
import type { PlaybookDetail, PlaybookSource, StoredPlaybook } from './types'

/** What the agent follows for `id`: the stored copy first, else the built-in. */
export function toPlaybookDetail(
  id: string,
  stored: StoredPlaybook | null,
  builtin: string | null,
): PlaybookDetail | null {
  const markdown = stored?.markdown ?? builtin
  if (markdown === null) return null
  const { playbook, errors } = parsePlaybook(markdown)
  const source: PlaybookSource =
    stored === null ? 'built-in' : builtin === null ? 'user' : 'customized'
  const base = stored?.builtinBase ?? null
  return {
    id,
    title: playbook.title || id,
    description: playbook.description,
    equipment: playbook.equipment,
    ...(playbook.estimatedTime && { estimatedTime: playbook.estimatedTime }),
    stepCount: playbook.steps.length,
    source,
    ...(source === 'customized' && {
      builtinChanged: base !== null && base !== playbookHash(builtin ?? ''),
    }),
    author: stored?.author ?? null,
    updatedAt: stored?.updatedAt ?? null,
    errors:
      playbook.name && playbook.name !== id
        ? [...errors, `name "${playbook.name}" differs from the id "${id}"`]
        : errors,
    markdown,
    playbook,
  }
}
