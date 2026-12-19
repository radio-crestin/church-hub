import { busSettings } from './busSettings'
import { type ChannelSource, channelSettings } from './channelSettings'
import { fxSettings } from './fxSettings'
import { hostReturnSettings } from './hostReturnSettings'
import { linkSettings } from './linkSettings'
import { outputSettings } from './outputSettings'
import type { Put } from './put'
import { channelStrip } from '../planner/stripPaths'
import type { ConsolePlan, Setting } from '../types'

/** A plan as console parameters ({address, value} in human units), in the order they are written. */
export function planSettings(
  plan: ConsolePlan,
  channelSource: ChannelSource,
): Setting[] {
  const settings: Setting[] = []
  const set: Put = (address, value) =>
    settings.push({ address: `/${address}`, value })
  for (const c of plan.channels) channelSettings(plan, c, channelSource, set)
  for (const ch of plan.freedChannels) {
    set(`${channelStrip(ch)}/config/name`, '')
    set(`${channelStrip(ch)}/config/color`, 'OFF')
    set(`${channelStrip(ch)}/mix/on`, 'OFF')
  }
  linkSettings(plan, set)
  for (const b of plan.buses) busSettings(plan, b, set)
  for (const f of plan.fx) fxSettings(plan, f, set)
  for (const h of plan.hostFx ?? []) hostReturnSettings(plan, h, set)
  for (const d of plan.dcas.filter((x) => !x.keepName)) {
    set(`dca/${d.number}/config/name`, d.name)
    set(`dca/${d.number}/config/color`, d.color)
  }
  outputSettings(plan, set)
  return settings
}
