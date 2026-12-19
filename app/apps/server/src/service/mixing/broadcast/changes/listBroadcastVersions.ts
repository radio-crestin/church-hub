import { listChangeGroups } from '../../changes/log/listChangeGroups'
import { listChanges } from '../../changes/log/listChanges'
import type { ChangeSource } from '../../changes/types'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'

/** One change set of the broadcast mix: what broadcast_restore takes back to before it. */
export interface BroadcastVersion {
  version: string
  label: string
  /** Unix ms of its first change. */
  at: number
  source: ChangeSource
  agent: string | null
  changes: number
}

const MAX_VERSIONS = 50

/** The broadcast mix's change sets, newest first: its reason, or what its first change set. */
export function listBroadcastVersions(): BroadcastVersion[] {
  return listChangeGroups(
    { targets: ['broadcast'], mixers: [VIRTUAL_MIXER_ID] },
    MAX_VERSIONS,
  ).map((group) => {
    const first = listChanges({ groupId: group.groupId, limit: 1 }).changes[0]
    const target = first?.change.target
    const what =
      target?.kind === 'broadcast'
        ? `${target.label} ${first?.change.param}`
        : ''
    return {
      version: group.groupId,
      label: group.reason ?? what.trim(),
      at: group.from,
      source: group.source,
      agent: group.agent,
      changes: group.changes,
    }
  })
}
