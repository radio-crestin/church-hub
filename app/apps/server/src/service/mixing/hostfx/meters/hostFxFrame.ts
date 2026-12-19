import type { LevelsFrame } from '../../meters/types'

/** The engine's `fx.meters` event. */
export interface EngineMeters {
  slots: {
    id: string
    /** Peaks since the last event, linear (1 is full scale). */
    peakIn: number
    peakOut: number
    effects: { id: string; meters: Record<string, number> }[]
  }[]
}

/** The quietest a meter shows, as the console's do. */
const FLOOR_DB = -90

const dbfs = (peak: number) =>
  peak > 0
    ? Math.max(FLOOR_DB, Math.round(20 * Math.log10(peak) * 10) / 10)
    : FLOOR_DB

/**
 * The engine's meters as a levels frame, keyed as a page reads them: each
 * slot's `hostfx:<slot>:in` and `:out` in dBFS, and a dynamics effect's gain
 * reduction (its `reduction` meter, dB) under `hostfx:<slot>:<effect>`.
 */
export function hostFxFrame({ slots }: EngineMeters): LevelsFrame {
  const frame: LevelsFrame = { levels: {}, gr: {} }
  for (const slot of slots) {
    frame.levels[`hostfx:${slot.id}:in`] = dbfs(slot.peakIn)
    frame.levels[`hostfx:${slot.id}:out`] = dbfs(slot.peakOut)
    for (const effect of slot.effects) {
      const reduction = effect.meters.reduction
      if (reduction !== undefined) {
        frame.gr[`hostfx:${slot.id}:${effect.id}`] = { comp: -reduction }
      }
    }
  }
  return frame
}
