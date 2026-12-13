import { randomUUID } from 'node:crypto'
import { type KnobChange, KnobChanges } from '@church-hub/mixer-osc'

import { lockParameter } from './locks/lockParameter'
import { resumeLocks } from './locks/resumeLocks'
import { upsertChange } from './log/upsertChange'
import { mixValueKey } from './mixValueKey'
import { fromConsoleValue } from '../console/fromConsoleValue'
import type { MixParam } from '../console/mixParamOfAddress'
import { onOutsideChange } from '../console/outsideChanges'
import { emitMixingEvent, onMixingEvent } from '../mixingEvents'
import type { MixValue } from '../types'

/** Each knob's log row, and the parameter it moves. */
const logged = new WeakMap<KnobChange, { id?: number; groupId: string }>()
const params = new Map<string, MixParam>()

/** Logs a console move as it stands, under the same row while the knob keeps moving. */
function saveKnob(knob: KnobChange): void {
  const param = params.get(knob.address)
  if (!param) return
  const row = logged.get(knob) ?? { groupId: randomUUID() }
  const after = fromConsoleValue(param.param, knob.to)
  const saved = upsertChange({
    id: row.id,
    groupId: row.groupId,
    source: 'console',
    reason: null,
    change: { ...param, value: after } as MixValue,
    before:
      knob.from === null ? null : fromConsoleValue(param.param, knob.from),
    after,
    status: 'applied',
    skipReason: null,
    undoOf: null,
    userId: null,
    userName: null,
    createdAt: knob.lastAt,
  })
  logged.set(knob, { id: saved.id, groupId: row.groupId })
  emitMixingEvent({ type: 'changes' })
}

const knobs = new KnobChanges(saveKnob)

/** Church Hub wrote this parameter: the operator's move of it, if any, is complete. */
export function endOperatorMove(key: string): void {
  knobs.end(key)
}

let watching = false

/**
 * The operator always wins: a mix parameter moved on the console or in
 * another app is locked from automation (Manual until resumed) and logged as
 * the operator's (`console`), one change per knob turn. Forgetting the
 * console (disconnect) ends the moves and resumes every lock.
 */
export function watchOperator(): void {
  if (watching) return
  watching = true
  onOutsideChange((change) => {
    const key = mixValueKey(change.target, change.param)
    params.set(key, { target: change.target, param: change.param })
    lockParameter(change.target, change.param)
    knobs.reported(key, change.before, change.value)
  })
  onMixingEvent((event) => {
    if (event.type !== 'status') return
    const { state, console: chosen } = event.status
    if (state !== 'connected') knobs.flush()
    if (state === 'disconnected' && chosen === null) resumeLocks('all')
  })
}
