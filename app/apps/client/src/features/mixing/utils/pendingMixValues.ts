import { applyToMixState } from './applyToMixState'
import { mixValueKey } from './mixValueKey'
import type { MixParamInfo, MixState, MixValue } from '../types'

/**
 * Values written but not yet all sent (a drag's last moves): a state read
 * back meanwhile still has an earlier one, so these stay on top of it until
 * the console has the last.
 */
const pending = new Map<string, MixValue>()

export function holdPendingMixValue(value: MixValue): void {
  pending.set(mixValueKey(value), value)
}

export function releasePendingMixValue(key: string): void {
  pending.delete(key)
}

/** The strips as read, with the values still on their way to the console. */
export function withPendingMixValues(state: MixState): MixState {
  let shown = state
  for (const value of pending.values()) shown = applyToMixState(shown, value)
  return shown
}

/** A block's parameters as read, with the values still on their way to the console. */
export function withPendingParams(params: MixParamInfo[]): MixParamInfo[] {
  if (pending.size === 0) return params
  return params.map((info) => {
    const value = pending.get(mixValueKey(info))
    return value ? { ...info, value: value.value } : info
  })
}
