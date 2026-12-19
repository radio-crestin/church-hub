import { BusPool } from './busPool'
import { consoleName } from './consoleName'
import type { Draft } from './draft'
import { planMonitors } from './planMonitors'
import { planSubgroups } from './planSubgroups'
import { setupText } from './setupText'
import type { BusPlan, ChannelPlan, FxPlan, HostFxSlotPlan } from '../types'

/**
 * The buses: monitor mixes, X32 subgroups, and the X32 buses that feed the
 * send effects the plan sets up (on the console or the computer). The PA's
 * buses are never a monitor mix or a subgroup.
 */
export function planBuses(
  draft: Draft,
  channels: ChannelPlan[],
  fx: FxPlan[],
  hostFx: HostFxSlotPlan[],
): BusPlan[] {
  const house = draft.request.houseBuses ?? []
  const named = draft.keep.buses
    ? (draft.now?.buses ?? [])
        .filter((b) => b.name && !house.includes(b.bus))
        .map((b) => b.bus)
    : []
  for (const bus of house.filter((b) => draft.limits.fxBuses.includes(b)))
    draft.warnings.push(
      setupText('houseOnFxBus', {
        bus,
        slot: draft.limits.fxBuses.indexOf(bus) + 1,
      }),
    )
  const pool = new BusPool(
    draft.limits.buses,
    [...new Set([...draft.limits.fxBuses, ...house])],
    named,
  )
  const buses = planMonitors(draft, pool)
  if (draft.limits.subgroups && (draft.request.options?.subgroups ?? true))
    buses.push(...planSubgroups(draft, channels, pool))
  // The bus of a slot the setup leaves alone stays as it is too.
  draft.limits.fxBuses.forEach((bus, i) => {
    const slot = fx.find(
      (f) => f.slot === i + 1 && (f.use === 'send' || f.use === 'spare'),
    )
    if (!slot || house.includes(bus)) return
    const host = hostFx.find((h) => h.replaces === i + 1)
    buses.push({
      bus,
      name: consoleName(host?.name ?? slot.name),
      kind: 'fx-send',
      stereo: false,
      tap: 'POST',
      color: 'BLi',
      why: `feeds FX${i + 1} (the X32's default FX source)${host ? ` and the computer's ${host.name}` : ''}; post-fader so the effect follows the channel fader`,
    })
  })
  return buses.sort((a, b) => a.bus - b.bus)
}
