import { hostFxTarget } from './hostFxTarget'
import type { HostFxWrite } from './types'
import type { ParamDesc } from '../plugins/types'
import type { ChainEffect, HostFxSlot } from '../types'

/** An installed plug-in's parameters that moved (a value set, a preset loaded), one write each, in the plug-in's units. */
export function pluginWrites(
  slot: HostFxSlot,
  effect: ChainEffect,
  before: ParamDesc[],
  after: ParamDesc[],
): HostFxWrite[] {
  const was = new Map(before.map((p) => [p.id, p.value]))
  const target = hostFxTarget(slot, effect)
  return after.flatMap((p) => {
    const value = was.get(p.id)
    if (p.readOnly || value === undefined || value === p.value) return []
    return [
      {
        change: { target, param: `plugin/${p.id}`, value: p.value },
        before: value,
        after: p.value,
      },
    ]
  })
}
