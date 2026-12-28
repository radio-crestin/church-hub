import { targetMixerId } from './targetMixerId'
import type { BroadcastValue } from './types'
import { findVirtualMixer } from '../../mixers/virtual/findVirtualMixer'
import { readBroadcastState } from '../store/readBroadcastState'
import type { BroadcastState } from '../types'

/** The mixes a set of changes is about, by their virtual mixer's id. */
export type MixStates = Map<string, BroadcastState>

/** Reads them as saved; refused when one of the mixers is gone. */
export function readMixStates(changes: BroadcastValue[]): MixStates {
  const ids = new Set(changes.map(targetMixerId))
  return new Map(
    [...ids].map((id) => [id, readBroadcastState(findVirtualMixer(id).id)]),
  )
}

/** The mix a change is about. */
export function mixStateOf(
  states: MixStates,
  change: BroadcastValue,
): BroadcastState {
  const state = states.get(targetMixerId(change))
  if (!state) throw new Error(`The mix of ${change.target.label} was not read`)
  return state
}
