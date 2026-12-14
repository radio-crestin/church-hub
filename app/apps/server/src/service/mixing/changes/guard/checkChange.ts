import { MAX_LEVEL_STEP_DB, OFF_DB } from './safetyLimits'
import type { MixParamValue, MixValue } from '../../types'
import type { SkipReason, TrackedSource } from '../types'

export interface ChangeCheck {
  change: MixValue
  source: TrackedSource
  /** What the console has now for this parameter. */
  current: MixParamValue
  locked: boolean
  tooManyWrites: boolean
  preacherChannel: number | null
  userRule: boolean
}

/** The main mix (the room) and the preacher's channel: never muted or lowered by automation. */
function isProtected({ change, preacherChannel }: ChangeCheck): boolean {
  const { target } = change
  return (
    target.kind === 'main' ||
    (target.kind === 'channel' && target.number === preacherChannel)
  )
}

function mutesOrLowers({ change, current }: ChangeCheck): boolean {
  if (change.param === 'on') return change.value === false && current !== false
  if (change.param === 'level') return change.value < Number(current)
  return false
}

/** A send faded fully out or back in: how automation mutes a send on X Air, not a level step. */
function switchesSend({ change, current, source }: ChangeCheck): boolean {
  return (
    source === 'automation' &&
    change.target.kind === 'send' &&
    (Number(change.value) <= OFF_DB || Number(current) <= OFF_DB)
  )
}

function stepTooLarge(check: ChangeCheck): boolean {
  const { change, current } = check
  if (change.param !== 'level' || switchesSend(check)) return false
  return Math.abs(change.value - Number(current)) > MAX_LEVEL_STEP_DB
}

/**
 * Why automation or the assistant may not write this change, or null when
 * it may: the operator holds it, it would mute or lower the main or the
 * preacher's channel, it moves a level too far at once, or the parameter was
 * written too often. The user's saved settings pass the protected and step
 * checks: they are the user's intent.
 */
export function checkChange(check: ChangeCheck): SkipReason | null {
  if (check.locked) return 'locked'
  if (!check.userRule && isProtected(check) && mutesOrLowers(check)) {
    return 'protected'
  }
  if (!check.userRule && stepTooLarge(check)) return 'step_too_large'
  if (check.tooManyWrites) return 'rate_limited'
  return null
}
