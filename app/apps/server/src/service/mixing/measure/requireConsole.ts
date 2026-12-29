import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { mixerFamily } from '../family/mixerFamily'
import { requireMixerFeature } from '../family/requireMixerFeature'
import type { OutputFamily } from '../rooms/outputs/types'
import { getActiveConsole } from '../tools/getActiveConsole'
import type { ConsoleKind } from '../types'

export interface MeasureConsole {
  /** The saved console's id. */
  consoleId: string
  kind: ConsoleKind
  /** Its mix family: the practice mixer is an X32. */
  family: OutputFamily
}

/**
 * The connected console a measurement writes to: `consoleId` (a speaker
 * output's `deviceId`), when set, must be the chosen console, so nothing is
 * written to another one.
 */
export function requireConsole(consoleId?: string): MeasureConsole {
  const kind = connectedSession().address.kind
  const chosen = getActiveConsole().console
  if (!chosen) {
    throw new MixingInputError(
      'No saved console is chosen: connect the one the speakers are on (osc_connect_device)',
    )
  }
  if (consoleId && consoleId !== chosen.id) {
    throw new MixingInputError(
      `It is on console "${consoleId}", and "${chosen.id}" is connected: connect it first (osc_connect_device)`,
    )
  }
  requireMixerFeature('roomMeasurement')
  return {
    consoleId: chosen.id,
    kind,
    family: mixerFamily(kind),
  }
}
