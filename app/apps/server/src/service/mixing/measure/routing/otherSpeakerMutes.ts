import type { OutputFamily } from '../../rooms/outputs/types'
import type { Room, Speaker } from '../../rooms/types'
import { mixPrefix } from '../mixPrefix'
import { stripLabel } from '../stripLabel'
import type { MeasureStep } from '../types'

const MIX_KINDS = ['main-l', 'main-r', 'main-lr', 'main-c', 'bus', 'matrix']

/**
 * The other speakers' mixes on this console muted, so only the speaker
 * under test plays. A mix it shares with them (`measured`: its own, both
 * buses of a linked pair) stays: they play the test signal together.
 */
export function otherSpeakerMutes(
  room: Room,
  speaker: Speaker,
  family: OutputFamily,
  consoleId: string,
  measured: readonly string[],
): MeasureStep[] {
  const byMix = new Map<string, string[]>()
  for (const other of room.speakers) {
    const output = other.output
    if (other.id === speaker.id || !output || !MIX_KINDS.includes(output.kind))
      continue
    if ((output.deviceId ?? consoleId) !== consoleId) continue
    const prefix = mixPrefix(family, output)
    if (measured.includes(prefix)) continue
    byMix.set(prefix, [...(byMix.get(prefix) ?? []), other.name])
  }
  return [...byMix].map(([prefix, names]) => ({
    address: `${prefix}/mix/on`,
    value: false,
    purpose: `${stripLabel(prefix)} muted while measuring: it drives ${names.join(', ')}`,
  }))
}
