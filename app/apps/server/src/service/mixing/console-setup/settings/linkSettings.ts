import type { Put } from './put'
import type { ConsolePlan } from '../types'

/** Odd/even pairs are linked or unlinked as the plan says; pairs it doesn't touch keep their link. */
export function linkSettings(plan: ConsolePlan, set: Put): void {
  const channels = new Set(plan.channels.map((c) => c.channel))
  for (const c of plan.channels.filter((x) => x.channel % 2 === 1)) {
    if (c.linked) set(`config/chlink/${c.channel}-${c.channel + 1}`, 'ON')
    else if (channels.has(c.channel + 1))
      set(`config/chlink/${c.channel}-${c.channel + 1}`, 'OFF')
  }
  const buses = new Set(plan.buses.map((b) => b.bus))
  for (const b of plan.buses.filter((x) => x.bus % 2 === 1)) {
    if (b.stereo) set(`config/buslink/${b.bus}-${b.bus + 1}`, 'ON')
    else if (buses.has(b.bus + 1))
      set(`config/buslink/${b.bus}-${b.bus + 1}`, 'OFF')
  }
}
