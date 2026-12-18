import { compSettings } from './compSettings'
import { insertSlot } from './insertSlot'
import { onOff, type Put } from './put'
import { busStrip } from '../planner/stripPaths'
import type { BusPlan, CompPlan, ConsolePlan } from '../types'

const MONITOR_LIMITER: CompPlan = {
  ratio: '10',
  thrDb: -6,
  attackMs: 1,
  releaseMs: 80,
  kneeDb: 0,
  why: 'protects ears and wedge drivers',
}
const SUBGROUP_COMP: CompPlan = {
  ratio: '2.0',
  thrDb: -15,
  attackMs: 30,
  releaseMs: 150,
  kneeDb: 3,
  why: 'glue',
}

/** A bus (both sides of a stereo pair): name and colour unless kept, LR, fader at 0 dB for subgroups and FX buses, its compressor or limiter, its insert. */
export function busSettings(plan: ConsolePlan, b: BusPlan, set: Put): void {
  const strips = b.stereo ? [b.bus, b.bus + 1] : [b.bus]
  strips.forEach((n, i) => {
    const bus = busStrip(plan.model, n)
    if (!b.keepName) {
      set(
        `${bus}/config/name`,
        i === 0 || !b.stereo ? b.name : `${b.name.slice(0, 10)} R`,
      )
      set(`${bus}/config/color`, b.color)
    }
    if (plan.model === 'x32') set(`${bus}/mix/st`, onOff(b.kind === 'subgroup'))
    if (b.kind === 'fx-send') set(`${bus}/mix/fader`, 0)
    if (b.kind === 'subgroup') {
      set(`${bus}/mix/fader`, 0)
      if (b.stereo) set(`${bus}/mix/pan`, i === 0 ? -100 : 100)
      if (!b.keepComp) compSettings(bus, SUBGROUP_COMP, set)
    }
    if (b.kind === 'monitor' && !b.keepComp)
      compSettings(bus, MONITOR_LIMITER, set, 'PEAK')
    if (b.insert)
      insertSlot(
        plan.model,
        bus,
        b.insert.slot,
        b.insert.side === 'R' ? 'R' : 'L',
        set,
      )
  })
}
