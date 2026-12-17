import { findParam } from './deviceChain'
import type { EqBand } from './eqResponse'
import type { MixParamInfo } from '../types'

const numberOf = (info: MixParamInfo | undefined, fallback: number) =>
  typeof info?.value === 'number' ? info.value : fallback

/** A block's EQ bands (eq/1/type, f, g, q, …) as the curve draws them. */
export function eqBands(params: MixParamInfo[]): EqBand[] {
  const bands: EqBand[] = []
  for (let n = 1; findParam(params, `eq/${n}/type`); n++) {
    const at = (what: string) => findParam(params, `eq/${n}/${what}`)
    const type = at('type')?.value
    bands.push({
      type: typeof type === 'string' ? type : 'PEQ',
      f: numberOf(at('f'), 1000),
      g: numberOf(at('g'), 0),
      q: numberOf(at('q'), 2),
    })
  }
  return bands
}
