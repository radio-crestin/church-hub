import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { leaseMeters } from '../meters/meterLease'

export const METER_CATEGORIES = [
  'all',
  'input',
  'gate',
  'compressor',
  'output',
  'bus',
  'main',
  'main_out',
  'matrix',
] as const

export type MeterCategory = (typeof METER_CATEGORIES)[number]

/** A meter reading: `hot` above -6 dBFS, `clip` at full scale (levels only). */
export interface MeterReading {
  channel: string
  db: number
  flag: 'hot' | 'clip' | null
}

/** Gain reduction is never hot: 0 dB there means the gate or compressor is idle. */
const flagOf = (db: number, category: string): MeterReading['flag'] => {
  if (category === 'gate' || category === 'compressor') return null
  return db >= -0.5 ? 'clip' : db > -6 ? 'hot' : null
}

/**
 * The console's meters now, by bank, in one category (`input` pre-fader,
 * `gate` and `compressor` as gain reduction, `output` post-fader on an X32,
 * `bus`, `main`, `main_out`, `matrix`) or all. Streams them for a few seconds
 * and stops when nobody reads. AI Mixing: osc_get_meters, /osc-meters.
 */
export async function getMeters(category: MeterCategory = 'all'): Promise<{
  ageMs: number | null
  meters: Record<string, MeterReading[]>
}> {
  if (!METER_CATEGORIES.includes(category)) {
    throw new MixingInputError(
      `\`category\` is one of ${METER_CATEGORIES.join(', ')}`,
    )
  }
  const { driver } = connectedSession()
  await leaseMeters('levels', () => driver.meterState.age < 1000)
  const snapshot = driver.meterState.getAll()
  const meters: Record<string, MeterReading[]> = {}
  for (const bank of Object.values(snapshot.banks)) {
    const readings = bank.channels
      .filter((c) => category === 'all' || c.category === category)
      .map(({ label, category: of, sample }) => {
        const db = Math.round(Math.max(-90, sample.db) * 10) / 10
        return { channel: label, db, flag: flagOf(db, of) }
      })
    if (readings.length > 0) meters[bank.name] = readings
  }
  return {
    ageMs: snapshot.timestamp ? Date.now() - snapshot.timestamp : null,
    meters,
  }
}
