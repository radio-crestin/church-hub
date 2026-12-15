import { mixingRequest } from './mixingRequest'
import type { ConsoleSetting } from '../types'

/** Every setting under a path of the console (`ch/01`, `fx/1`, `dca`), with what it has now; refused (409) unless connected. */
export function fetchConsoleSettings(
  prefix: string,
): Promise<ConsoleSetting[]> {
  return mixingRequest<ConsoleSetting[]>(
    `settings?prefix=${encodeURIComponent(prefix)}`,
  )
}
