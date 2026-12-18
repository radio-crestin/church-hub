import { compSettings } from './compSettings'
import type { Put } from './put'
import { pad2 } from '../planner/stripPaths'
import type { ConsolePlan } from '../types'

/** The protection limiters, and the matrices fed from the main mix. */
export function outputSettings(plan: ConsolePlan, set: Put): void {
  for (const limiter of plan.outputs.limiters)
    compSettings(limiter.strip, { ...limiter, kneeDb: 0 }, set, 'PEAK')
  for (const m of plan.outputs.matrices) {
    const mtx = `mtx/${pad2(m.matrix)}`
    set(`${mtx}/config/name`, m.name)
    set(`${mtx}/config/color`, m.kind === 'fill' ? 'YE' : 'WH')
    set(`main/st/mix/${pad2(m.matrix)}/on`, 'ON')
    set(`main/st/mix/${pad2(m.matrix)}/level`, 0)
  }
}
