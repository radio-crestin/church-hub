import { randomUUID } from 'node:crypto'

import { commitBroadcast } from './commitBroadcast'
import { guardBroadcast } from './guardBroadcast'
import { inBroadcastTurn } from './inBroadcastTurn'
import { logBroadcastWrites } from './logBroadcastWrites'
import { type MixStates, mixStateOf, readMixStates } from './mixStates'
import { readBroadcastValue } from './readBroadcastValue'
import type { BroadcastApply, BroadcastValue } from './types'
import { withTakeover } from './withTakeover'
import { writeBroadcastValue } from './writeBroadcastValue'
import { countAutomationWrites } from '../../changes/guard/automationWrites'
import { mixValueKey } from '../../changes/mixValueKey'
import type { TrackedResult } from '../../changes/types'
import { mixingLogger } from '../../logger'
import { mixerTag } from '../../mixers/consoleTag'
import { emitMixingEvent } from '../../mixingEvents'

/**
 * applyTracked for the virtual mixers: the assistant's and automation's changes to the one that plays are checked
 * first while it is on air (guardBroadcast: those refused are skipped); the rest go to their mixes together, one new
 * setup and one live state each (commitBroadcast); each is logged in one group with the value it replaced. Throws what
 * a mix refused (a node that isn't there, a setup it can't run): nothing written, nothing logged. `undoOf[i]`: the change `changes[i]` undoes.
 */
export function applyBroadcastTracked(
  input: BroadcastApply,
  undoOf: (number | null)[] = [],
): Promise<TrackedResult> {
  return inBroadcastTurn(() => applyBroadcastNow(input, undoOf))
}

/** applyBroadcastTracked inside a broadcast turn already taken (an undo, a restore). */
export async function applyBroadcastNow(
  input: BroadcastApply,
  undoOf: (number | null)[] = [],
): Promise<TrackedResult> {
  const groupId = input.groupId ?? randomUUID()
  const changes = withTakeover(input.changes)
  const states = readMixStates(changes)
  const valueNow = (from: MixStates, change: BroadcastValue) =>
    readBroadcastValue(mixStateOf(from, change), change)
  const befores = changes.map((change) => valueNow(states, change))
  const skips = guardBroadcast({ ...input, changes }, befores, states)
  const allowed = changes.filter((_, i) => skips[i] === null)
  if (allowed.length > 0) {
    const drafts = structuredClone(states)
    for (const change of allowed) {
      writeBroadcastValue(mixStateOf(drafts, change), change)
    }
    await commitBroadcast(
      [...states].map(([mixerId, before]) => ({
        mixerId,
        before,
        after: drafts.get(mixerId) ?? before,
      })),
    )
  }
  const now = readMixStates(changes)
  const logged = logBroadcastWrites({
    input: { ...input, changes },
    groupId,
    writes: allowed.map((change) => ({
      change,
      before: befores[changes.indexOf(change)] ?? null,
      after: valueNow(now, change),
    })),
    skipped: changes.flatMap((change, i) => {
      const skip = skips[i]
      return skip ? [{ change, before: befores[i] ?? null, skip }] : []
    }),
    undoOf,
  })
  if (logged.skipped.length > 0) {
    mixingLogger.info('Skipped broadcast mix changes', {
      source: input.source,
      skipped: logged.skipped.map((c) => [c.change, c.skipReason]),
    })
  }
  if (input.source === 'ai' || input.source === 'automation') {
    const keys = allowed.map((c) => mixValueKey(c.target, c.param))
    countAutomationWrites(keys, input.source === 'ai')
  }
  if (logged.touched && !logged.quiet) emitMixingEvent({ type: 'changes' })
  // Its pages read the new setup once: after a drag, not on each of its moves.
  if (allowed.length > 0 && (!input.gesture || input.gesture.end)) {
    emitMixingEvent({ type: 'broadcast' })
  }
  return {
    groupId,
    mixer: mixerTag('virtual', [...states.keys()][0] ?? null),
    applied: logged.applied,
    skipped: logged.skipped,
    failed: null,
  }
}
