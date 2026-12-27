import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { CONSOLE_METER_CATEGORIES } from '../meters/consoleMeterCategories'
import { leaseLevels } from '../meters/leaseLevels'
import { leaseMeters } from '../meters/meterLease'

export const METER_CATEGORIES = [
  'all',
  'input',
  'gate',
  'compressor',
  'bus',
  'main',
  'main_out',
  'matrix',
  'console',
  ...CONSOLE_METER_CATEGORIES,
] as const

export type MeterCategory = (typeof METER_CATEGORIES)[number]

/** A meter reading: `hot` above -6 dBFS, `clip` at full scale (levels only). */
export interface MeterReading {
  channel: string
  db: number
  flag: 'hot' | 'clip' | null
}

const REDUCTIONS = new Set(['gate', 'compressor', 'console_automix'])
const CONSOLE_SET: ReadonlySet<string> = new Set(CONSOLE_METER_CATEGORIES)

/** Gain reduction is never hot: 0 dB there means the gate, compressor or automixer is idle. */
const flagOf = (db: number, category: string): MeterReading['flag'] => {
  if (REDUCTIONS.has(category)) return null
  return db >= -0.5 ? 'clip' : db > -6 ? 'hot' : null
}

/** Whether a reading of this category is asked for. */
function wanted(asked: MeterCategory, category: string): boolean {
  // An X Air's other banks have readings nobody shows, too: no strip's either (`console_fx_internal`).
  if (asked === 'all') return !category.startsWith('console_')
  if (asked === 'console') return CONSOLE_SET.has(category)
  return asked === category
}

/**
 * The console's meters now, by bank, in one category (`input` pre-fader,
 * `gate` and `compressor` as gain reduction, `bus`, `main`, `main_out`
 * (X Air), `matrix`) or all the strips' (`all`); or, on an X Air, its other
 * banks (`console`: inputs and USB returns, effects, outputs, automix
 * gains, DCAs, or one `console_*` of them), the meters Routing & FX ›
 * Meters draws. Streams the set for a few seconds and stops when nobody
 * reads. AI Mixing: osc_get_meters, /osc-meters.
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
  const others = driver.consoleMeterAddresses
  const consoleSet = category === 'console' || CONSOLE_SET.has(category)
  if (consoleSet && others.length === 0) {
    throw new MixingInputError(
      "This console has no other meter banks: an X Air's inputs, effects, outputs, automix and DCA meters",
    )
  }
  if (consoleSet) {
    await leaseMeters('console', () =>
      others.every((address) => driver.meterState.getBank(address)),
    )
  } else {
    await leaseLevels(driver)
  }
  const snapshot = driver.meterState.getAll()
  const meters: Record<string, MeterReading[]> = {}
  for (const bank of Object.values(snapshot.banks)) {
    const readings = bank.channels
      .filter((c) => wanted(category, c.category))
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
