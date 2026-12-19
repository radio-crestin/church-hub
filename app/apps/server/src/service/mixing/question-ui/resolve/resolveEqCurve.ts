import type { z } from 'zod'

import { numberParam } from './numberParam'
import { paramsOf } from './paramsOf'
import { stripNameOf } from './stripNameOf'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixParamInfo } from '../../console/readTargetParams'
import type { eqCurveSchema } from '../schemas/eqCurve'
import type { ShownEqCurveUi } from '../types'

type EqBandUi = ShownEqCurveUi['bands'][number]

/** The console's band types as an agent names them (VEQ draws as a bell too). */
const AGENT_TYPES: Record<string, EqBandUi['type']> = {
  LCut: 'highpass',
  LShv: 'lowshelf',
  PEQ: 'peq',
  VEQ: 'peq',
  HShv: 'highshelf',
  HCut: 'lowpass',
}

function consoleBands(params: Map<string, MixParamInfo>): EqBandUi[] {
  const bands: EqBandUi[] = []
  for (let n = 1; params.has(`eq/${n}/type`); n++) {
    const type = params.get(`eq/${n}/type`)?.value
    bands.push({
      type: AGENT_TYPES[String(type)] ?? 'peq',
      f: numberParam(params, `eq/${n}/f`, 1000),
      g: numberParam(params, `eq/${n}/g`, 0),
      q: numberParam(params, `eq/${n}/q`, 2),
    })
  }
  return bands
}

/** An EQ curve; with `of`, the strip's curve now: shown as it is, or as the before of the agent's. */
export async function resolveEqCurve(
  ui: z.infer<typeof eqCurveSchema>,
): Promise<ShownEqCurveUi> {
  const { of, ...shown } = ui
  if (!of) return shown
  const now = consoleBands(await paramsOf(of))
  if (now.length === 0) throw new MixingInputError(`${of} has no EQ`)
  return {
    ...shown,
    label: shown.label ?? stripNameOf(of),
    ...(shown.bands.length > 0 ? { before: now } : { bands: now }),
  }
}
