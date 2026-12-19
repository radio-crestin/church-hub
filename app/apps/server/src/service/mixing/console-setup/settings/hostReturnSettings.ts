import { eqSettings } from './eqSettings'
import { groupMask } from './fxSettings'
import type { Put } from './put'
import { busSendLevel, sendLevel } from './sendLevel'
import { pad2, sendIndex } from '../planner/stripPaths'
import type { ConsolePlan, HostFxSlotPlan } from '../types'

/**
 * The strips a Host FX effect comes back on, set like an FX return: named
 * (host_fx_routing_apply names them the same), flat and unprocessed (the
 * effect has its own filters), up in the main mix, in the FX DCA and mute
 * group, and sending to no FX bus or send (the effect would feed itself). In
 * the monitor mixes only in-ears get a little of the plate; an X Air FX
 * return keeps its bus sends, as for the console's own effect on it.
 */
export function hostReturnSettings(
  plan: ConsolePlan,
  h: HostFxSlotPlan,
  set: Put,
): void {
  const dca = groupMask(plan.dcas, `Host ${h.name}`)
  const mute = groupMask(plan.muteGroups, `Host ${h.name}`)
  const pair = h.returns.length > 1
  h.returns.forEach((strip, i) => {
    set(`${strip}/config/name`, h.name)
    set(`${strip}/config/color`, 'BL')
    if (plan.model === 'x32') set(`${strip}/config/icon`, 61)
    set(`${strip}/mix/fader`, 0)
    set(`${strip}/mix/on`, 'ON')
    set(`${strip}/mix/${plan.model === 'x32' ? 'st' : 'lr'}`, 'ON')
    set(`${strip}/mix/pan`, pair ? (i === 0 ? -100 : 100) : 0)
    if (strip.startsWith('ch/')) {
      set(`${strip}/preamp/hpon`, 'OFF')
      set(`${strip}/gate/on`, 'OFF')
      set(`${strip}/dyn/on`, 'OFF')
    }
    eqSettings(strip, [], set)
    set(`${strip}/grp/dca`, dca)
    set(`${strip}/grp/mute`, mute)
    if (!/^rtn\/\d$/.test(strip))
      for (const b of plan.buses) {
        const iemPlate =
          b.kind === 'monitor' &&
          b.monitor === 'iem' &&
          h.feeds === 'vocal-plate'
        busSendLevel(
          plan.model,
          b,
          `${strip}/mix/${pad2(b.bus)}`,
          iemPlate ? -15 : undefined,
          set,
        )
      }
    if (plan.model !== 'xair') return
    for (const f of plan.fx.filter((x) => x.use !== 'insert' && !x.userSet))
      sendLevel(
        'xair',
        `${strip}/mix/${sendIndex('xair', { fx: f.slot })}`,
        undefined,
        set,
      )
  })
}
