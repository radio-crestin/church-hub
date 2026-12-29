import { noteLoggedGroup } from './loggedGroups'
import { pruneChanges } from './pruneChanges'
import { toMixChange } from './toMixChange'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import { callingSession } from '../../mcp/callingSession'
import { activeMixer } from '../../mixers/activeMixer'
import { mixerNamer } from '../../mixers/consoleTag'
import type { MixerRef } from '../../mixers/types'
import type { MixParamValue } from '../../types'
import { mixValueKey } from '../mixValueKey'
import { notePassing } from '../passingChanges'
import type { MixChange } from '../types'

export type ChangeEntry = Omit<
  MixChange,
  'id' | 'undoneBy' | 'at' | 'mixer' | 'resetOf' | 'sessionId'
> & {
  /** The Church Hub session (terminal tab) the agent ran in; the one whose tool runs now when omitted. */
  sessionId?: string | null
  /** The effect type change whose new effect reset this setting; none when omitted. */
  resetOf?: number | null
  /** The mixer it went to; the chosen console when omitted. */
  mixer?: MixerRef | null
  /** Rewrites this entry (a console knob still moving); a new one when omitted. */
  id?: number
  at?: number
}

const json = (value: MixParamValue | null) =>
  value === null ? null : JSON.stringify(value)

/** Logs one change, or rewrites it under its id; returns it as logged. */
export function upsertChange(entry: ChangeEntry): MixChange {
  const mixer = entry.mixer === undefined ? activeMixer() : entry.mixer
  const row = {
    groupId: entry.groupId,
    source: entry.source,
    reason: entry.reason,
    paramKey: mixValueKey(entry.change.target, entry.change.param),
    value: JSON.stringify({ ...entry.change, setting: entry.setting }),
    beforeValue: json(entry.before),
    afterValue: json(entry.after),
    status: entry.status,
    skipReason: entry.skipReason,
    undoOf: entry.undoOf,
    resetOf: entry.resetOf ?? null,
    userId: entry.user?.id ?? null,
    userName: entry.user?.name ?? null,
    agentName: entry.agent,
    sessionId: entry.sessionId ?? (entry.agent ? callingSession() : null),
    mixerKind: mixer?.kind ?? 'console',
    mixerId: mixer?.id ?? null,
    createdAt: new Date(entry.at ?? Date.now()),
  }
  const saved = getDatabase()
    .insert(mixingChanges)
    .values({ ...row, id: entry.id })
    .onConflictDoUpdate({ target: mixingChanges.id, set: row })
    .returning()
    .get()
  if (entry.id === undefined) pruneChanges(saved.id)
  notePassing(saved.id)
  noteLoggedGroup(entry.groupId, entry.source)
  return toMixChange(saved, null, mixerNamer())
}
