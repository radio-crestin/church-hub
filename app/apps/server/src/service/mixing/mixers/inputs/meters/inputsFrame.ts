import { watchedInputs } from './watchedInputs'
import type { LevelsFrame } from '../../../meters/types'

/** The quietest a meter shows, as the console's do. */
const FLOOR_DB = -90

const shown = (db: number) => Math.max(FLOOR_DB, Math.round(db * 10) / 10)

/**
 * The sound inputs' levels (the audio process's `devices.levels`, peaks in
 * dBFS by device) as a levels frame: `input:<key>` the loudest of a device's
 * inputs, `input:<key>:<n>` each of them, `<key>` its id or `console`.
 */
export function inputsFrame(devices: Record<string, number[]>): LevelsFrame {
  const levels: LevelsFrame['levels'] = {}
  for (const [id, peaks] of Object.entries(devices)) {
    const key = watchedInputs().get(id)
    if (key === undefined) continue
    levels[`input:${key}`] = shown(Math.max(FLOOR_DB, ...peaks))
    peaks.forEach((peak, i) => {
      levels[`input:${key}:${i + 1}`] = shown(peak)
    })
  }
  return { levels, gr: {} }
}
