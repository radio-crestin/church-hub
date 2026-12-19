import { closeMatches, closeText } from './closeMatches'
import { pickOne } from './pickOne'
import type { ParamDesc } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** A plug-in's parameter by id or name ("Decay", or "Band 2 Gain" with its group). */
export function resolveParam(
  params: ParamDesc[],
  key: string,
  pluginName: string,
): ParamDesc {
  const found = pickOne(params, key, (p) => [
    String(p.id),
    p.name,
    ...(p.group ? [`${p.group} ${p.name}`] : []),
  ])
  if (found) return found
  const names = params
    .filter((p) => !p.hidden)
    .map((p) => (p.group ? `${p.group} ${p.name}` : p.name))
  throw new MixingInputError(
    `${pluginName} has no parameter "${key}".${closeText(closeMatches(key, names))} (host_fx_params lists them.)`,
  )
}
