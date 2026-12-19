import { readMixState } from '../../console/consoleConnection'

/** The console's channel names now, by channel number; unnamed channels left out. */
export function channelNamesNow(): Record<string, string> {
  const names: Record<string, string> = {}
  for (const strip of readMixState().channels) {
    const name = strip.name.trim()
    if (name) names[String(strip.number)] = name
  }
  return names
}
