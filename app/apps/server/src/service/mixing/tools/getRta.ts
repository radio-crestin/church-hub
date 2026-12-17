import { getRtaFrequencies } from '@church-hub/mixer-osc'

import { connectedSession } from '../console/consoleConnection'
import { leaseMeters } from '../meters/meterLease'

/**
 * The console's real-time analyser now: dB per band, 20 Hz to 18.7 kHz on a
 * log scale, with each band's frequency. Streams it for a few seconds and
 * stops when nobody reads. AI Mixing: osc_get_rta.
 */
export async function getRta(): Promise<{
  available: boolean
  ageMs: number | null
  frequencies: number[]
  bins: number[]
}> {
  const { driver } = connectedSession()
  if (!driver.hasRta) {
    return { available: false, ageMs: null, frequencies: [], bins: [] }
  }
  await leaseMeters('rta', () => driver.rtaState.age < 1000)
  const rta = driver.rtaState.getCurrent()
  if (!rta) return { available: false, ageMs: null, frequencies: [], bins: [] }
  return {
    available: true,
    ageMs: Date.now() - rta.timestamp,
    frequencies: getRtaFrequencies(rta.bins.length).map(Math.round),
    bins: rta.bins.map((db) => Math.round(db * 10) / 10),
  }
}
