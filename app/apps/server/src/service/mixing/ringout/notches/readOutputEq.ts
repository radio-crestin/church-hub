import type { EqBand, OutputEq } from './types'
import { connectedSession } from '../../console/consoleConnection'
import { parameterMeta } from '../../console/consoleParameters'
import { MixingInputError } from '../../console/mixingErrors'
import { mixParamAddress } from '../../console/mixValueAddress'
import { readMixValues } from '../../console/readMixValues'
import type { StripTarget } from '../../types'

const FIELDS = ['type', 'f', 'g', 'q'] as const

/** The bands an output's EQ has on this console (X32 and X Air buses and main: 6). */
function bandCount(output: StripTarget): number {
  const kind = connectedSession().address.kind
  const base = mixParamAddress(kind, output, 'eq/on').replace(/\/on$/, '')
  let count = 0
  while (parameterMeta(kind, `${base}/${count + 1}/type`)) count++
  return count
}

/** An output's EQ now: on or off, and every band. */
export async function readOutputEq(output: StripTarget): Promise<OutputEq> {
  const count = bandCount(output)
  if (count === 0)
    throw new MixingInputError('That output has no parametric EQ')
  const reads = [
    { target: output, param: 'eq/on' },
    ...Array.from({ length: count }, (_, i) =>
      FIELDS.map((field) => ({
        target: output,
        param: `eq/${i + 1}/${field}`,
      })),
    ).flat(),
  ]
  const [on, ...values] = await readMixValues(reads)
  const bands: EqBand[] = Array.from({ length: count }, (_, i) => {
    const [type, hz, gainDb, q] = values.slice(i * 4, i * 4 + 4)
    return {
      band: i + 1,
      type: String(type),
      hz: Number(hz),
      gainDb: Number(gainDb),
      q: Number(q),
    }
  })
  return { output, on: on === true, bands }
}
