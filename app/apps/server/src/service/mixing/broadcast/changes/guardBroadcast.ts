import { type MixStates, mixStateOf } from './mixStates'
import { onAirNow } from './onAirNow'
import { targetMixerId } from './targetMixerId'
import type { BroadcastApply, BroadcastValue } from './types'
import { writeBroadcastValue } from './writeBroadcastValue'
import {
  aiSetTooSoon,
  tooManyWrites,
} from '../../changes/guard/automationWrites'
import { MAX_LEVEL_STEP_DB, OFF_DB } from '../../changes/guard/safetyLimits'
import { mixValueKey } from '../../changes/mixValueKey'
import type { SkipReason } from '../../changes/types'
import { MixingConflictError } from '../../console/mixingErrors'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import type { MixParamValue } from '../../types'
import type { BroadcastSaved, BroadcastState } from '../types'

/** Changes that rebuild the mix, take it off air or switch its output: only a person makes them on air. */
function structural(change: BroadcastValue, saved: BroadcastSaved): boolean {
  const { param, value } = change
  if (
    ['config', 'channels', 'inserts', 'output', 'bufferFrames'].includes(param)
  ) {
    return true
  }
  if (param.startsWith('card/')) return true
  if (param === 'enabled') return value === false
  if (param === 'onAir') return value === 'backup'
  if (param === 'profiles') {
    return JSON.parse(String(value)).length < saved.config.profiles.length
  }
  return false
}

/**
 * It switches on a mix that goes out, to OBS or the stream, whichever mixer it is: the service would be heard through
 * another sound, and OBS's own is muted for it.
 */
function goesOut(
  change: BroadcastValue,
  changes: BroadcastValue[],
  saved: BroadcastState,
): boolean {
  const starts = change.param === 'enabled' && change.value === true
  if (!starts || saved.live.enabled) return false
  const mixerId = targetMixerId(change)
  const after = structuredClone(saved)
  for (const other of changes) {
    if (targetMixerId(other) === mixerId) writeBroadcastValue(after, other)
  }
  return after.config.output.target !== 'none'
}

const isLevel = (param: string) =>
  param === 'faderDb' || param === 'trimDb' || param.startsWith('send/')

/** It would pull down the master, or pull down or switch off a channel the preacher speaks on. */
function isProtected(
  change: BroadcastValue,
  before: MixParamValue | null,
  saved: BroadcastSaved,
): boolean {
  const { target, param, value } = change
  const lowered =
    param === 'faderDb' && typeof before === 'number' && Number(value) < before
  if (target.node === 'master') return lowered
  if (target.node !== 'channel' || !target.name) return false
  if (!saved.config.detect.speech.includes(target.name)) return false
  return lowered || (param === 'follow' && value === 'alwaysOff')
}

function tooFar(change: BroadcastValue, before: MixParamValue | null): boolean {
  if (!isLevel(change.param) || typeof before !== 'number') return false
  const after = Number(change.value)
  if (before <= OFF_DB || after <= OFF_DB) return false
  return Math.abs(after - before) > MAX_LEVEL_STEP_DB
}

/**
 * The assistant's and automation's changes to the mix that plays, while it is on air, held to the console's rules: the
 * master and the preacher's channels never pulled down, at most 10 dB a step, the write pace.
 * A change that rebuilds the mix or takes it off air is refused outright ("the operator applies this"), and so is
 * switching on another mix that goes out; an agent's undo among them. Off air, for a person, and in a switch of OBS's sound, nothing is skipped; nor in an undo.
 */
export function guardBroadcast(
  input: BroadcastApply,
  befores: (MixParamValue | null)[],
  states: MixStates,
): (SkipReason | null)[] {
  const guarded = input.source === 'ai' || input.source === 'automation'
  const isAgentsUndo = input.source === 'undo' && Boolean(input.agent)
  const none = input.changes.map(() => null)
  if (!(guarded || isAgentsUndo) || input.switchesObs || !onAirNow()) {
    return none
  }
  const playing = playingMixerId()
  const heard = (change: BroadcastValue) => targetMixerId(change) === playing
  const refused = input.changes.find((change) => {
    const saved = mixStateOf(states, change)
    return (
      (heard(change) && structural(change, saved)) ||
      goesOut(change, input.changes, saved)
    )
  })
  if (refused) {
    throw new MixingConflictError(
      `On air: the operator applies this (${refused.target.label}, ${refused.param})`,
    )
  }
  if (isAgentsUndo) return none
  const keys = input.changes.map((c) => mixValueKey(c.target, c.param))
  const paced = input.approved !== true
  const aiTooSoon = paced && input.source === 'ai' && aiSetTooSoon()
  return input.changes.map((change, i) => {
    const key = keys[i] as string
    const before = befores[i] ?? null
    if (!heard(change)) return null
    if (isProtected(change, before, mixStateOf(states, change))) {
      return 'protected'
    }
    if (tooFar(change, before)) return 'step_too_large'
    if (aiTooSoon || (paced && tooManyWrites(key))) return 'rate_limited'
    return null
  })
}
