import { type EqBand, eqBands } from './eqBands'
import { eqBandsRendered } from './eqBandsRendered'
import { nothing } from './nothing'
import { readSwitch } from './readSwitch'
import type { ChainStage } from './types'

/** Bands of `bands` set differently in `other` (by number); all of them when `all`. */
const differing = (bands: EqBand[], other: EqBand[], all: boolean) =>
  bands.filter(
    (b) =>
      all || JSON.stringify(b) !== JSON.stringify(other[b.band - 1] ?? null),
  )

/**
 * The EQ: ahead of the capture, every band as set. Already in it, each changed band is taken out (its exact inverse:
 * a bell or shelf of the opposite gain) and the new one put in; switching the EQ on or off adds or takes out them all.
 */
export const eqStage: ChainStage = {
  name: 'EQ',
  owns: (path) => path.startsWith('eq/'),
  render: (before, after, ahead) => {
    const on = readSwitch(after, 'eq/on')
    const wasOn = readSwitch(before, 'eq/on')
    if (ahead) return on ? eqBandsRendered(eqBands(after), 1) : nothing()
    if (!on && !wasOn) {
      return {
        ops: [],
        notSimulated: [
          "The channel's EQ is off, so its band changes change nothing: switch it on too (eq/on true).",
        ],
      }
    }
    const was = eqBands(before)
    const now = eqBands(after)
    const out = wasOn
      ? eqBandsRendered(differing(was, now, !on), -1)
      : nothing()
    const into = on
      ? eqBandsRendered(differing(now, was, !wasOn), 1)
      : nothing()
    return {
      ops: [...out.ops, ...into.ops],
      notSimulated: [...out.notSimulated, ...into.notSimulated],
    }
  },
}
