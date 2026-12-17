import { mixingRequest } from './mixingRequest'
import type { MixParamInfo } from '../types'

/** Every parameter of one console block (a strip, a send, an effect, a preamp) with its value now. */
export function fetchTargetParams(targetKey: string): Promise<MixParamInfo[]> {
  return mixingRequest<MixParamInfo[]>(
    `params?target=${encodeURIComponent(targetKey)}`,
  )
}
