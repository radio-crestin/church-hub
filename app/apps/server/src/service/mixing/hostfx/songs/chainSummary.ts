import type { SongHostFxSlot } from './types'
import { findBuiltInEffect } from '../effects/builtInEffect'
import { round } from '../effects/round'

/** "Vocal Plate: Vocal Plate (pre-delay 40 ms, decay 2.4 s, …), Vocal Opto (bypassed)". */
export function chainSummary(slot: SongHostFxSlot): string {
  const effects = slot.chain.map((e) => {
    const builtIn = findBuiltInEffect(e.effect)
    const values = Object.entries(e.params).map(([id, value]) => {
      const param = builtIn?.params.find((p) => p.id === id)
      if (!param) return `${id} ${value}`
      const shown =
        param.choices?.[Math.round(value)] ??
        `${round(value)}${param.unit ? ` ${param.unit}` : ''}`
      return `${param.name.toLowerCase()} ${shown}`
    })
    const details = [...(e.bypass ? ['bypassed'] : []), ...values].join(', ')
    return `${builtIn?.name ?? e.effect}${details ? ` (${details})` : ''}`
  })
  return `${slot.name}: ${effects.join(', ') || 'no effects'}`
}
