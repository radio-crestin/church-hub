import type { Draft } from './draft'
import { fxMembers, inGroup, MUTE_LAYOUT } from './groupLayouts'
import type { ChannelPlan, FxPlan, GroupPlan, HostFxSlotPlan } from '../types'

/** Mute groups for the effects, the band and the playback, as many as the console has. */
export function planMuteGroups(
  draft: Draft,
  channels: ChannelPlan[],
  fx: FxPlan[],
  hostFx: HostFxSlotPlan[],
): GroupPlan[] {
  const fxReturns = fxMembers(fx, hostFx)
  const used = MUTE_LAYOUT.filter((spec) =>
    spec.fx ? fxReturns.length > 0 : channels.some((c) => inGroup(spec, c)),
  )
  return used.slice(0, draft.limits.muteGroups).map((spec, i): GroupPlan => {
    const number = i + 1
    const members = spec.fx
      ? fxReturns
      : channels
          .filter((c) => inGroup(spec, c))
          .map((c) => {
            c.muteGroups.push(number)
            return c.name
          })
    return {
      number,
      name: spec.name,
      color: spec.color,
      members,
      why: spec.why,
    }
  })
}
