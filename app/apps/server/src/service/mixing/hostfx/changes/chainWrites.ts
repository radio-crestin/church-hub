import { chainValue } from './chainValue'
import { hostFxTarget } from './hostFxTarget'
import type { HostFxWrite } from './types'
import type { ChainEffect, HostFxSlot } from '../types'

/** Same effects in the same order, each with the same plug-in state and parameter names: only values or bypass moved. */
function sameShape(before: ChainEffect[], after: ChainEffect[]): boolean {
  if (before.length !== after.length) return false
  return before.every((b, i) => {
    const a = after[i] as ChainEffect
    const keys = (e: ChainEffect) => Object.keys(e.params).sort().join()
    return (
      a.id === b.id &&
      a.effect === b.effect &&
      JSON.stringify(a.state) === JSON.stringify(b.state) &&
      keys(a) === keys(b)
    )
  })
}

/**
 * What a chain edit wrote, for the change log: a built-in parameter or a
 * bypass that moved, one write each; anything else (an effect added, taken
 * out, swapped or moved, a preset that set new parameters, a recall) as the
 * whole chain, which an undo puts back exactly.
 */
export function chainWrites(
  slot: HostFxSlot,
  before: ChainEffect[],
  after: ChainEffect[],
): HostFxWrite[] {
  if (!sameShape(before, after)) {
    return [
      {
        change: {
          target: hostFxTarget(slot),
          param: 'chain',
          value: chainValue(after),
        },
        before: chainValue(before),
        after: chainValue(after),
      },
    ]
  }
  return after.flatMap((a, i) => {
    const b = before[i] as ChainEffect
    const target = hostFxTarget(slot, a)
    const writes: HostFxWrite[] = []
    if (a.bypass !== b.bypass) {
      writes.push({
        change: { target, param: 'bypass', value: a.bypass },
        before: b.bypass,
        after: a.bypass,
      })
    }
    for (const [id, value] of Object.entries(a.params)) {
      const was = b.params[id] as number
      if (value === was) continue
      writes.push({
        change: { target, param: `param/${id}`, value },
        before: was,
        after: value,
      })
    }
    return writes
  })
}
