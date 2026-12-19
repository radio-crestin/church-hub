import { compSettings } from './compSettings'
import { eqSettings } from './eqSettings'
import { insertSlot } from './insertSlot'
import { bits, onOff, type Put } from './put'
import { sendLevel } from './sendLevel'
import { sendSettings } from './sendSettings'
import { SOURCE_RULES } from '../planner/sourceRules'
import { channelStrip, pad2 } from '../planner/stripPaths'
import type { ChannelPlan, ConsolePlan, GatePlan } from '../types'

/** The input a channel takes now: X32 its source number, X Air 1-16 for In 1-16 and 17-18 for the aux in. */
export type ChannelSource = (channel: number) => number | undefined

function gateSettings(ch: string, gate: GatePlan | undefined, set: Put): void {
  if (!gate) {
    set(`${ch}/gate/on`, 'OFF')
    return
  }
  set(`${ch}/gate/on`, 'ON')
  set(`${ch}/gate/mode`, gate.mode)
  set(`${ch}/gate/thr`, gate.thrDb)
  set(`${ch}/gate/range`, gate.rangeDb)
  set(`${ch}/gate/attack`, gate.attackMs)
  set(`${ch}/gate/hold`, gate.holdMs)
  set(`${ch}/gate/release`, gate.releaseMs)
}

const xairSocket = (source: number) =>
  source <= 16 ? `In${pad2(source)}` : source === 17 ? 'L' : 'R'

/**
 * One channel: name, colour, icon, its source when it moves (with what it
 * brings from its old strip), HPF, gate, compressor, EQ, LR, pan, sends,
 * groups, de-esser and the PA sends' tap when asked (houseTap). What it keeps
 * is not written at all. Gain, phantom,
 * fader and mute are never planned (a moved input only carries its own).
 */
export function channelSettings(
  plan: ConsolePlan,
  c: ChannelPlan,
  channelSource: ChannelSource,
  set: Put,
): void {
  const ch = channelStrip(c.channel)
  set(`${ch}/config/name`, c.name)
  set(`${ch}/config/color`, c.color)
  if (plan.model === 'x32') set(`${ch}/config/icon`, c.icon)
  if (c.fromChannel !== c.channel) {
    const source = channelSource(c.fromChannel) || c.fromChannel
    // X Air: the preamp belongs to the socket, so its gain and phantom move with the input.
    if (plan.model === 'x32') set(`${ch}/config/source`, source)
    else set(`${ch}/config/insrc`, xairSocket(source))
  }
  for (const [field, value] of Object.entries(c.carried ?? {}))
    set(`${ch}/${field}`, value)
  const kept = new Set(c.kept ?? [])
  if (!kept.has('hpf')) {
    set(`${ch}/preamp/hpon`, onOff(c.hpf.on))
    if (c.hpf.on) set(`${ch}/preamp/hpf`, c.hpf.hz)
  }
  if (!kept.has('gate')) gateSettings(ch, c.gate, set)
  if (!kept.has('comp')) {
    if (c.comp)
      compSettings(
        ch,
        c.comp,
        set,
        SOURCE_RULES[c.role].family === 'drums' ? 'PEAK' : 'RMS',
      )
    else set(`${ch}/dyn/on`, 'OFF')
  }
  if (!kept.has('eq')) eqSettings(ch, c.eq, set, c.keptBands)
  // A channel carrying this console's own output keeps its assignments and sends: no loop.
  if (!c.leaveRouting) {
    set(`${ch}/mix/${plan.model === 'x32' ? 'st' : 'lr'}`, onOff(c.toMain))
    sendSettings(plan, ch, c, set)
  }
  set(`${ch}/mix/pan`, c.pan)
  set(`${ch}/grp/dca`, bits(c.dcas))
  set(`${ch}/grp/mute`, bits(c.muteGroups))
  if (c.deEsser) insertSlot(plan.model, ch, c.deEsser.slot, c.deEsser.side, set)
  for (const send of c.sendsOff ?? [])
    sendLevel(plan.model, `${ch}/mix/${pad2(send)}`, undefined, set)
  // Asked for (houseTap): only these sends' tap, nothing else of the house mix.
  for (const send of c.postSends ?? []) {
    if (plan.model === 'xair') set(`${ch}/mix/${pad2(send)}/tap`, 'POST')
    else set(`${ch}/mix/${pad2(send % 2 === 1 ? send : send - 1)}/type`, 'POST')
  }
}
