import type { MixerWriter } from './types'
import { getUserById } from '../../../users/users'
import { upsertChange } from '../../changes/log/upsertChange'
import type { MixChange } from '../../changes/types'
import { emitMixingEvent } from '../../mixingEvents'
import type { MixerTarget, MixParamValue } from '../../types'

/** One setting of a mixer itself that changed: `before` null when it wasn't there to read. */
export interface MixerWrite {
  target: MixerTarget
  param: string
  before: MixParamValue | null
  after: MixParamValue
  /** The change this one undoes. */
  undoOf?: number
}

/** Logs changes of mixers themselves in one group, each with the value it replaced, so Undo puts it back. */
export function logMixerChanges(
  { userId, groupId, ...by }: MixerWriter & { groupId: string },
  writes: MixerWrite[],
): MixChange[] {
  if (writes.length === 0) return []
  const user =
    userId == null
      ? null
      : { id: userId, name: getUserById(userId)?.name ?? null }
  const logged = writes.map(({ target, param, before, after, undoOf }) =>
    upsertChange({
      groupId,
      source: by.source,
      reason: by.reason,
      agent: by.agent ?? null,
      sessionId: by.sessionId ?? null,
      user,
      change: { target, param, value: after },
      before,
      after,
      status: 'applied',
      skipReason: null,
      undoOf: undoOf ?? null,
      mixer: { kind: target.mixer, id: target.id },
    }),
  )
  emitMixingEvent({ type: 'changes' })
  return logged
}
