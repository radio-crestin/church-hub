import { readMixState } from '../console/consoleConnection'
import {
  type MixParamInfo,
  readTargetParams,
} from '../console/readTargetParams'
import type { MixState, MixTarget } from '../types'

/**
 * Every strip as the console has it (name, colour, mute, fader, pan, DCAs),
 * and with a target, all of its parameters. AI Mixing: osc_get_state,
 * osc_get_scene.
 */
export async function getMixerState(target?: MixTarget): Promise<{
  state: MixState
  params: MixParamInfo[] | null
}> {
  return {
    state: readMixState(),
    params: target ? await readTargetParams(target) : null,
  }
}
