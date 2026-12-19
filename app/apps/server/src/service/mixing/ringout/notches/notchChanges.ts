import { freeBands } from './freeBands'
import type { Notch, OutputEq } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixParamValue, MixValue } from '../../types'

/**
 * The writes that put a notch in its band (a free one for a new notch), switching the EQ on when it was off: then
 * every other band is made neutral first (no gain, cuts turned into flat peaking bands), so turning it on adds nothing
 * but the notches. Keeps `eq` current for the next notch.
 */
export function notchChanges(
  eq: OutputEq,
  notch: Notch,
  taken: number[],
): { notch: Notch; changes: MixValue[] } {
  const band = notch.band ?? freeBands(eq, taken)[0]
  if (band === undefined) {
    throw new MixingInputError(
      'No free EQ band left on that output: every band is in use',
    )
  }
  const changes: MixValue[] = []
  const write = (param: string, from: MixParamValue, to: MixParamValue) => {
    if (from !== to) changes.push({ target: eq.output, param, value: to })
  }
  if (!eq.on) {
    for (const other of eq.bands) {
      if (other.band === band || taken.includes(other.band)) continue
      if (other.type === 'LCut' || other.type === 'HCut') {
        write(`eq/${other.band}/type`, other.type, 'PEQ')
        other.type = 'PEQ'
      }
      write(`eq/${other.band}/g`, other.gainDb, 0)
      other.gainDb = 0
    }
  }
  const before = eq.bands.find((b) => b.band === band)
  if (!before) throw new MixingInputError(`The EQ has no band ${band}`)
  write(`eq/${band}/type`, before.type, 'PEQ')
  write(`eq/${band}/f`, before.hz, notch.hz)
  write(`eq/${band}/q`, before.q, notch.q)
  write(`eq/${band}/g`, before.gainDb, notch.gainDb)
  if (!eq.on) write('eq/on', false, true)
  eq.on = true
  Object.assign(before, {
    type: 'PEQ',
    hz: notch.hz,
    q: notch.q,
    gainDb: notch.gainDb,
  })
  return { notch: { ...notch, band }, changes }
}
