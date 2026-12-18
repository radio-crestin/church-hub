import { randomUUID } from 'node:crypto'
import { type KnobChange, KnobChanges } from '@church-hub/mixer-osc'

import { lockParameter } from './locks/lockParameter'
import { resumeLocks } from './locks/resumeLocks'
import { upsertChange } from './log/upsertChange'
import { mixValueKey } from './mixValueKey'
import { catchUp, keepBaseline } from './watch/catchUp'
import { isWatched, onWatchChange } from './watch/watchers'
import { currentSession } from '../console/consoleConnection'
import { loggedValue } from '../console/loggedValue'
import { type OutsideChange, onOutsideChange } from '../console/outsideChanges'
import { fromConsoleValue } from '../console/paramValue'
import { emitMixingEvent, onMixingEvent } from '../mixingEvents'

/** Each knob's log row, and the parameter it moves. */
const logged = new WeakMap<KnobChange, { id?: number; groupId: string }>()
const params = new Map<
  string,
  Pick<OutsideChange, 'target' | 'param' | 'meta' | 'address'>
>()

/** Logs a console move as it stands, under the same row while the knob keeps moving. */
function saveKnob(knob: KnobChange): void {
  const param = params.get(knob.address)
  if (!param) return
  const row = logged.get(knob) ?? { groupId: randomUUID() }
  const session = currentSession()
  const value = (raw: string | number) =>
    session
      ? loggedValue(session, param.address, param.meta, raw)
      : fromConsoleValue(param.meta, raw)
  const after = value(knob.to)
  const saved = upsertChange({
    id: row.id,
    groupId: row.groupId,
    source: 'console',
    reason: null,
    change: { target: param.target, param: param.param, value: after },
    before: knob.from === null ? null : value(knob.from),
    after,
    status: 'applied',
    skipReason: null,
    undoOf: null,
    user: null,
    agent: null,
    at: knob.lastAt,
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
 * The operator always wins: a parameter moved on the console or in
 * another app is locked from automation (Manual until resumed). While
 * someone watches (the Changes view open, an agent's lease: CH-259) it is also
 * logged as the operator's (`console`), one change per knob turn; when
 * watching resumes, what changed meanwhile is logged at once (catchUp).
 * Forgetting the console (disconnect) ends the moves and resumes every lock.
 */
export function watchOperator(): void {
  if (watching) return
  watching = true
  onOutsideChange((change) => {
    const key = mixValueKey(change.target, change.param)
    params.set(key, change)
    lockParameter(change.target, change.param)
    if (isWatched()) knobs.reported(key, change.before, change.value)
  })
  onWatchChange((watched) => {
    if (watched) {
      void catchUp()
      return
    }
    knobs.flush()
    void keepBaseline()
  })
  onMixingEvent((event) => {
    if (event.type !== 'status') return
    const { state, console: chosen } = event.status
    if (state !== 'connected') knobs.flush()
    else if (!isWatched()) void keepBaseline()
    if (state === 'disconnected' && chosen === null) resumeLocks('all')
  })
}
