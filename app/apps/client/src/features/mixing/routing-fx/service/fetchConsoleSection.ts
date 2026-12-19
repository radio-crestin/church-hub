import { mixingRequest } from '../../service/mixingRequest'
import type { MixParamInfo } from '../../types'

/** The console's own parameters under these address prefixes (`routing`, `config/mute`, `-prefs`), with their values now. */
export function fetchConsoleSection(
  sections: readonly string[],
): Promise<MixParamInfo[]> {
  const query = sections
    .map((section) => `section=${encodeURIComponent(section)}`)
    .join('&')
  return mixingRequest<MixParamInfo[]>(`params?target=console&${query}`)
}
