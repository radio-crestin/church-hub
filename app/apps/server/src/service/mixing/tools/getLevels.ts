import { connectedSession } from '../console/consoleConnection'
import { foldMeterBank, type HeldLevel } from '../meters/foldMeterBank'
import { leaseMeters } from '../meters/meterLease'
import type { GainReduction } from '../meters/types'

/**
 * One level per strip now (dBFS, a stereo strip's louder side), with each
 * strip's gate and compressor gain reduction: the compact form of getMeters.
 * AI Mixing: osc_get_levels.
 */
export async function getLevels(): Promise<{
  ageMs: number | null
  levels: Record<string, number>
  gainReduction: Record<string, GainReduction>
}> {
  const { driver } = connectedSession()
  await leaseMeters('levels', () => driver.meterState.age < 1000)
  const snapshot = driver.meterState.getAll()
  const held = new Map<string, HeldLevel>()
  const reduction = new Map<string, GainReduction>()
  for (const bank of Object.values(snapshot.banks)) {
    foldMeterBank(bank, held, reduction)
  }
  const levels: Record<string, number> = {}
  for (const [strip, { left, right }] of held) {
    levels[strip] = Math.max(left, right ?? -90)
  }
  return {
    ageMs: snapshot.timestamp ? Date.now() - snapshot.timestamp : null,
    levels,
    gainReduction: Object.fromEntries(reduction),
  }
}
