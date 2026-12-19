import type { ParamDesc } from './types'

/** The visible parameters whose name or group contains the text (all with none). */
export function filterParams(params: ParamDesc[], text?: string): ParamDesc[] {
  const wanted = text?.toLowerCase() ?? ''
  return params.filter(
    (p) =>
      !p.hidden &&
      (!wanted || `${p.group ?? ''} ${p.name}`.toLowerCase().includes(wanted)),
  )
}
