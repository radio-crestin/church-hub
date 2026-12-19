import { eqSettings } from './eqSettings'
import { bits, type Put } from './put'
import { busSendLevel, sendLevel } from './sendLevel'
import { pad2, sendIndex } from '../planner/stripPaths'
import type { ConsolePlan, FxPlan, GroupPlan } from '../types'

export const groupMask = (groups: GroupPlan[], member: string) =>
  bits(groups.filter((g) => g.members.includes(member)).map((g) => g.number))

/** The strips the computer's effects come back on: set as theirs (hostReturnSettings). */
const hostReturnStrips = (plan: ConsolePlan) =>
  (plan.hostFx ?? []).flatMap((h) => h.returns)

/** A slot the computer took over: its return muted (the send would play the console's effect too), unless the computer plays on it. */
function spareSettings(plan: ConsolePlan, f: FxPlan, set: Put): void {
  const host = (plan.hostFx ?? []).find((h) => h.replaces === f.slot)
  if (plan.model === 'xair')
    set(`fxsend/${f.slot}/config/name`, host?.name ?? f.name)
  for (const strip of f.returns.filter(
    (s) => !hostReturnStrips(plan).includes(s),
  )) {
    set(`${strip}/config/name`, f.name)
    set(`${strip}/mix/on`, 'OFF')
  }
}

/**
 * No return feeds an FX bus or send (a loop); in-ears get a little of the
 * vocal plate so the singer hears the room. On X Air an FX return keeps its
 * bus sends; its sends to the user's own effects stay theirs.
 */
function returnSends(
  plan: ConsolePlan,
  strip: string,
  plate: boolean,
  set: Put,
): void {
  if (plan.model === 'x32') {
    for (const b of plan.buses) {
      const iemPlate = b.kind === 'monitor' && b.monitor === 'iem' && plate
      busSendLevel(
        plan.model,
        b,
        `${strip}/mix/${pad2(b.bus)}`,
        iemPlate ? -15 : undefined,
        set,
      )
    }
    return
  }
  for (const f of plan.fx.filter((x) => x.use !== 'insert' && !x.userSet))
    sendLevel(
      'xair',
      `${strip}/mix/${sendIndex('xair', { fx: f.slot })}`,
      undefined,
      set,
    )
}

/**
 * A send or insert effect: its type and parameters; a send effect also its
 * named, filtered returns in the FX DCA and mute group (the plate kept as the
 * computer's fallback with its return muted; a return the computer plays on
 * is set as the computer's).
 */
export function fxSettings(plan: ConsolePlan, f: FxPlan, set: Put): void {
  if (f.use === 'kept') return
  if (f.use === 'spare') {
    spareSettings(plan, f, set)
    return
  }
  set(`fx/${f.slot}/type`, f.type)
  // X Air takes an effect's parameters in real units; X32 as a 0-100 % position.
  for (const p of f.params)
    set(
      `fx/${f.slot}/par/${pad2(p.par)}`,
      plan.model === 'xair' ? p.value : p.percent,
    )
  if (f.use !== 'send') return
  if (plan.model === 'xair') {
    set(`fxsend/${f.slot}/config/name`, f.name)
    set(`fxsend/${f.slot}/mix/on`, 'ON')
    set(`fxsend/${f.slot}/mix/fader`, 0)
  }
  const member = `FX${f.slot} ${f.name}`
  const dca = groupMask(plan.dcas, member)
  const mute = groupMask(plan.muteGroups, member)
  if (f.returns.some((strip) => hostReturnStrips(plan).includes(strip))) return
  f.returns.forEach((strip, i) => {
    const stereoPair = f.returns.length > 1
    set(
      `${strip}/config/name`,
      stereoPair ? `${f.name.slice(0, 10)} ${i === 0 ? 'L' : 'R'}` : f.name,
    )
    set(`${strip}/config/color`, 'BL')
    if (plan.model === 'x32') set(`${strip}/config/icon`, 61)
    set(`${strip}/mix/fader`, 0)
    if (f.fallback) set(`${strip}/mix/on`, 'OFF')
    set(`${strip}/mix/${plan.model === 'x32' ? 'st' : 'lr'}`, 'ON')
    set(`${strip}/mix/pan`, stereoPair ? (i === 0 ? -100 : 100) : 0)
    eqSettings(strip, f.returnEq, set)
    set(`${strip}/grp/dca`, dca)
    set(`${strip}/grp/mute`, mute)
    returnSends(plan, strip, f.type === 'PLAT', set)
  })
}
