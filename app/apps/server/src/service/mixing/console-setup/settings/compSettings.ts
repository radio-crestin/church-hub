import type { Put } from './put'
import type { CompPlan } from '../types'

/** A compressor (or limiter) on a strip. */
export function compSettings(
  strip: string,
  comp: Omit<CompPlan, 'why'>,
  set: Put,
  det: 'PEAK' | 'RMS' = 'RMS',
): void {
  set(`${strip}/dyn/on`, 'ON')
  set(`${strip}/dyn/mode`, 'COMP')
  set(`${strip}/dyn/det`, det)
  set(`${strip}/dyn/thr`, comp.thrDb)
  set(`${strip}/dyn/ratio`, comp.ratio)
  set(`${strip}/dyn/knee`, comp.kneeDb)
  set(`${strip}/dyn/attack`, comp.attackMs)
  set(`${strip}/dyn/release`, comp.releaseMs)
}
