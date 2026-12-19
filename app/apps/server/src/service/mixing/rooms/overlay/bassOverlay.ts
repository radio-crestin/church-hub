import { bassSuggestions } from './bassSuggestions'
import { PRESSURE_SCALE, SPREAD_SCALE } from './overlayScales'
import type { BassMap, OverlayAcoustics, RoomOverlay } from './overlayTypes'
import { rampColor } from './rampColor'
import { MixingInputError } from '../../console/mixingErrors'
import type { Room } from '../types'

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * The bass over the floor at listening height: the predicted spread (the
 * default; the lowest mode when nothing plays bass yet) or one mode's
 * pressure, with the seat and sub moves the placement advice suggests.
 */
export function bassOverlay(
  room: Room,
  acoustics: OverlayAcoustics,
  wanted: BassMap,
): RoomOverlay {
  const { field } = acoustics.view
  const map = wanted === 'spread' && !field.bassSpreadDb ? 0 : wanted
  const suggestions = bassSuggestions(acoustics, room.speakers)
  const at = `at ${field.z} m`
  if (map === 'spread') {
    const spread = field.bassSpreadDb ?? []
    return {
      legend: { title: `Bass spread 25-120 Hz ${at}`, scale: SPREAD_SCALE },
      field: {
        ...field,
        colors: spread.map((db) => rampColor(SPREAD_SCALE.stops, db)),
      },
      suggestions,
      facts: {
        map: 'spread',
        heightM: field.z,
        rangeDb: [round1(Math.min(...spread)), round1(Math.max(...spread))],
        legend:
          'floor cells coloured by how much the 25-120 Hz response varies there: green 3 dB (smooth), yellow 6, orange 9, red 12 dB or more (uneven)',
        suggestions: suggestions.map((s) => s.label),
      },
    }
  }
  const mode = field.modes[map]
  if (!mode) {
    throw new MixingInputError(
      `bassMap: mode ${map} is not mapped; this room maps modes 0-${field.modes.length - 1} (the lowest first)`,
    )
  }
  const name = `${mode.freqHz} Hz${mode.label ? ` (${mode.label})` : ''}`
  return {
    legend: { title: `Mode ${map}: ${name} ${at}`, scale: PRESSURE_SCALE },
    field: {
      ...field,
      colors: mode.pressure.map((p) => rampColor(PRESSURE_SCALE.stops, p)),
    },
    suggestions,
    facts: {
      map: `mode ${map}`,
      ...(wanted === 'spread' && {
        note: 'no bass spread: nothing plays bass to a primary mic position yet, so the lowest mode is shown',
      }),
      mode: { freqHz: mode.freqHz, label: mode.label },
      heightM: field.z,
      legend:
        "floor cells coloured by the mode's relative pressure: red +1 and blue -1 the two phases at full strength, white 0 a node (the mode is not heard there)",
      suggestions: suggestions.map((s) => s.label),
    },
  }
}
