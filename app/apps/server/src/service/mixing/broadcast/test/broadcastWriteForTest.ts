import type { TrackedSource } from '../../changes/types'
import { MixingInputError } from '../../console/mixingErrors'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'
import type { MixParamValue } from '../../types'
import { applyBroadcastTracked } from '../changes/applyBroadcastTracked'
import { broadcastTarget } from '../changes/broadcastTarget'
import { nodeOf } from '../config/nodeOf'
import { readBroadcast } from '../store/readBroadcast'

const SOURCES: TrackedSource[] = ['operator', 'automation', 'ai']

interface TestWrite {
  at?: string
  insert?: string
  param: string
  value: MixParamValue
}

/**
 * Test servers only: writes to the broadcast mix as `source` (the assistant, automation), with the guards those get
 * while on air. Each change names its node (`at`, by name; none: the whole mix) and, for an insert, its id.
 */
export function broadcastWriteForTest(
  body: Record<string, unknown>,
  userId: number | null,
) {
  const source = body.source as TrackedSource
  if (!SOURCES.includes(source)) throw new MixingInputError('Unknown `source`')
  if (!Array.isArray(body.changes) || body.changes.length === 0) {
    throw new MixingInputError('`changes` must be a non-empty array')
  }
  const mixerId = virtualMixerId(
    typeof body.mixer === 'string' ? body.mixer : undefined,
  )
  const { config } = readBroadcast(mixerId)
  const changes = (body.changes as TestWrite[]).map((change) => ({
    target: broadcastTarget(
      mixerId,
      change.at ? nodeOf(config, change.at) : undefined,
      change.insert,
    ),
    param: change.param,
    value: change.value,
  }))
  return applyBroadcastTracked({
    source,
    reason: typeof body.reason === 'string' ? body.reason : null,
    userId,
    agent: source === 'ai' ? 'e2e' : null,
    changes,
  })
}
