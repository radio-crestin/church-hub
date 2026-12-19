import type { z } from 'zod'

import { numberParam } from './numberParam'
import { paramsOf } from './paramsOf'
import { stripNameOf } from './stripNameOf'
import type { MixParamInfo } from '../../console/readTargetParams'
import type { dynamicsSchema } from '../schemas/dynamics'
import type { DynamicsValues, ShownDynamicsUi } from '../types'

type DynamicsInput = z.infer<typeof dynamicsSchema>

const DEFAULTS: DynamicsValues = {
  threshold: -20,
  ratio: 3,
  knee: 0,
  expander: false,
  range: 60,
  mode: 'GATE',
}

const GATE_MODES = new Set<string>(['EXP2', 'EXP3', 'EXP4', 'GATE', 'DUCK'])

/** The compressor's (dyn/*) or gate's (gate/*) settings as the console has them now. */
function consoleValues(
  params: Map<string, MixParamInfo>,
  device: DynamicsInput['device'],
): DynamicsValues {
  if (device === 'gate') {
    const mode = String(params.get('gate/mode')?.value)
    return {
      ...DEFAULTS,
      threshold: numberParam(params, 'gate/thr', -80),
      range: numberParam(params, 'gate/range', 60),
      mode: GATE_MODES.has(mode) ? (mode as DynamicsValues['mode']) : 'GATE',
    }
  }
  // The console's ratio is a choice: "4.0" is 4:1.
  const ratio = Number(params.get('dyn/ratio')?.value)
  return {
    ...DEFAULTS,
    threshold: numberParam(params, 'dyn/thr', 0),
    ratio: Number.isFinite(ratio) && ratio >= 1 ? ratio : 1,
    knee: numberParam(params, 'dyn/knee', 0),
    expander: params.get('dyn/mode')?.value === 'EXP',
  }
}

/** The values given, over a base: what is left out keeps the base's. */
function valuesOver(
  base: DynamicsValues,
  given: Partial<DynamicsValues> | undefined,
): DynamicsValues {
  const defined = Object.entries(given ?? {}).filter(([, v]) => v !== undefined)
  return { ...base, ...Object.fromEntries(defined) }
}

/** A compressor's or gate's curve; with `of`, the strip's settings now: shown as they are, or as the before of the agent's. */
export async function resolveDynamics(
  ui: DynamicsInput,
): Promise<ShownDynamicsUi> {
  const { of, before, label, device, type, ...given } = ui
  if (!of) {
    const after = valuesOver(DEFAULTS, given)
    return {
      type,
      device,
      ...(label && { label }),
      ...after,
      ...(before && { before: valuesOver(after, before) }),
    }
  }
  const now = consoleValues(await paramsOf(of), device)
  const changed = Object.values(given).some((v) => v !== undefined)
  const name = label ?? stripNameOf(of)
  return {
    type,
    device,
    ...(name && { label: name }),
    ...valuesOver(now, given),
    ...(changed && { before: now }),
  }
}
