import { BusPool } from './busPool'
import { consoleName } from './consoleName'
import type { Draft } from './draft'
import { planMonitors } from './planMonitors'
import { planSubgroups } from './planSubgroups'
import type { BusPlan, ChannelPlan, FxPlan } from '../types'

/** The buses: monitor mixes, X32 subgroups, and the X32 buses that feed the send effects the plan sets up. */
export function planBuses(
  draft: Draft,
  channels: ChannelPlan[],
  fx: FxPlan[],
): BusPlan[] {
  const named = draft.keep.buses
    ? (draft.now?.buses ?? []).filter((b) => b.name).map((b) => b.bus)
    : []
  const pool = new BusPool(draft.limits.buses, draft.limits.fxBuses, named)
  const buses = planMonitors(draft, pool)
  if (draft.limits.subgroups && (draft.request.options?.subgroups ?? true))
    buses.push(...planSubgroups(draft, channels, pool))
  // The bus of a slot the setup leaves alone stays as it is too.
  draft.limits.fxBuses.forEach((bus, i) => {
    const slot = fx.find((f) => f.slot === i + 1 && f.use === 'send')
    if (!slot) return
    buses.push({
      bus,
      name: consoleName(slot.name),
      kind: 'fx-send',
      stereo: false,
      tap: 'POST',
      color: 'BLi',
      why: `feeds FX${i + 1} (the X32's default FX source); post-fader so the effect follows the channel fader`,
    })
  })
  return buses.sort((a, b) => a.bus - b.bus)
}
