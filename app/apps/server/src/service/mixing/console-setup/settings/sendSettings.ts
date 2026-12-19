import type { Put } from './put'
import { busSendLevel, sendLevel } from './sendLevel'
import { LIMITS } from '../planner/modelLimits'
import { sendIndex } from '../planner/stripPaths'
import type { BusPlan, ChannelPlan, ConsolePlan } from '../types'

/** The level a channel sends to a planned bus: its monitor level, 0 dB into its subgroup, its FX send on an X32 FX bus. */
function busLevel(
  plan: ConsolePlan,
  c: ChannelPlan,
  b: BusPlan,
): number | undefined {
  if (b.kind === 'monitor')
    return c.monitorSends.find((m) => m.to === b.bus)?.levelDb
  if (b.kind === 'subgroup') return c.subgroup === b.bus ? 0 : undefined
  return c.fxSends.find(
    (f) => plan.model === 'x32' && LIMITS.x32.fxBuses[f.to - 1] === b.bus,
  )?.levelDb
}

/** A channel's sends to every planned bus (level and tap) and, on X Air, to the FX sends. A mix kept as it is gets nothing. */
export function sendSettings(
  plan: ConsolePlan,
  ch: string,
  c: ChannelPlan,
  set: Put,
): void {
  const tapped = new Set<number>()
  for (const b of plan.buses) {
    if (b.keepSends) continue
    const send = `${ch}/mix/${sendIndex(plan.model, { bus: b.bus })}`
    busSendLevel(plan.model, b, send, busLevel(plan, c, b), set)
    // X Air taps every send on its own (/tap); X32 taps a send pair from its odd send (/type).
    if (plan.model === 'xair') {
      set(`${send}/tap`, b.tap)
      continue
    }
    const odd = b.bus % 2 === 1 ? b.bus : b.bus - 1
    // A pair shared with a kept mix or the PA keeps its tap: the house mix is the PA's.
    const pairKept =
      plan.buses.some(
        (x) => x.keepSends && (x.bus === odd || x.bus === odd + 1),
      ) || (plan.houseBuses ?? []).some((x) => x === odd || x === odd + 1)
    if (tapped.has(odd) || pairKept) continue
    tapped.add(odd)
    const pairSend = `${ch}/mix/${sendIndex(plan.model, { bus: odd })}`
    set(`${pairSend}/type`, b.tap)
    if (b.stereo) set(`${pairSend}/panFollow`, 'ON')
  }
  if (plan.model !== 'xair') return
  for (const f of plan.fx.filter(
    (x) => x.use === 'send' || x.use === 'spare',
  )) {
    const send = `${ch}/mix/${sendIndex('xair', { fx: f.slot })}`
    sendLevel(
      'xair',
      send,
      c.fxSends.find((x) => x.to === f.slot)?.levelDb,
      set,
    )
    set(`${send}/tap`, 'POST')
  }
}
