import type { HeatScale } from './overlayTypes'

/** The octave bands the absorption is given in (Hz), as room_acoustics_map's view.bands. */
export const OCTAVE_BANDS_HZ = [125, 250, 500, 1000, 2000, 4000]

/** Predicted bass spread (dB over 25-120 Hz): smooth green to uneven red. */
export const SPREAD_SCALE: HeatScale = {
  stops: [
    [3, '#16a34a'],
    [6, '#facc15'],
    [9, '#f97316'],
    [12, '#dc2626'],
  ],
  unit: 'dB',
  low: 'smooth',
  high: 'uneven',
}

/** A mode's relative pressure: one phase blue, the other red, white at a node. */
export const PRESSURE_SCALE: HeatScale = {
  stops: [
    [-1, '#2563eb'],
    [-0.5, '#93c5fd'],
    [0, '#ffffff'],
    [0.5, '#fca5a5'],
    [1, '#dc2626'],
  ],
  unit: '',
  low: 'antinode, one phase',
  high: 'antinode, other phase',
  mid: 'node',
}

/** A surface's absorption coefficient: reflective red to absorbent teal. */
export const ABSORPTION_SCALE: HeatScale = {
  stops: [
    [0.02, '#dc2626'],
    [0.15, '#f59e0b'],
    [0.4, '#84cc16'],
    [0.8, '#0d9488'],
  ],
  unit: '',
  low: 'reflective',
  high: 'absorbent',
}

/** A reflection's colour by its order: 1st, 2nd, 3rd and later. */
export const REFLECTION_COLORS = ['#e11d48', '#7c3aed', '#0891b2']

export const reflectionColor = (order: number) =>
  REFLECTION_COLORS[
    Math.max(0, Math.min(order, REFLECTION_COLORS.length) - 1)
  ] as string

/** Where a seat or a sub would give smoother bass. */
export const SUGGESTION_COLOR = '#16a34a'
