import type { MixParamInfo, MixParamValue } from '../../types'

/** Writes a parameter shown in the Detail pane; `end` marks a drag (one change in the log). */
export type ParamWrite = (
  info: MixParamInfo,
  value: MixParamValue,
  end?: boolean,
) => void

/** A parameter control's test id: `mixing-detail-channel:1-gate-thr`. */
export function paramTestId(info: MixParamInfo, key: string): string {
  return `mixing-detail-${key}-${info.param.replaceAll('/', '-')}`
}
