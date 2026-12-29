import {
  getSceneSchema,
  parseScene,
  scnTokenToHuman,
  wingPreampOf,
  XAIR_INSRC_VALUES,
} from '@church-hub/mixer-osc'

import type { InputGain } from './gainTypes'
import { consoleLayout } from '../../console/consoleLayout'
import { tokenIn } from '../timeline/tokenIn'
import type { SceneFamily } from '../timeline/types'

/** X Air's aux in: its two line inputs are preamps 17 and 18. */
const XAIR_AUX: Record<string, number> = { L: 17, R: 18 }

/**
 * The preamp a channel took in a recorded scene and its gain, by Church Hub's rule (channelHeadamp): an X Air
 * through its input socket (insrc), a WING through its source, an X32 the local input of the same number (preamp 000 feeds channel 1).
 */
export function sceneHeadampGain(
  lines: string[],
  family: SceneFamily,
  channel: number,
): InputGain {
  const schema = getSceneSchema(family)
  const scene = parseScene(lines)
  const value = (address: string) => {
    const token = tokenIn(scene, address, schema)
    const meta = schema.meta(address)
    return token === null || !meta ? undefined : scnTokenToHuman(token, meta)
  }
  let input: number | undefined
  if (family === 'xair') {
    const insrc = value(`/ch/${String(channel).padStart(2, '0')}/config/insrc`)
    const socket = typeof insrc === 'number' ? XAIR_INSRC_VALUES[insrc] : insrc
    input =
      XAIR_AUX[String(socket)] ??
      (/^In(\d+)$/.test(String(socket))
        ? Number(String(socket).slice(2))
        : undefined)
  } else if (family === 'wing') {
    const ch = `/ch/${String(channel).padStart(2, '0')}/config`
    const at = value(`${ch}/altsrc`) === 'ON' ? 'alt' : 'src'
    input =
      wingPreampOf(
        String(value(`${ch}/${at}grp`)),
        Number(value(`${ch}/${at}in`)),
      ) ?? undefined
  } else if (channel >= 1 && channel <= 32) {
    input = channel - 1
  }
  if (input === undefined) return {}
  const gain = value(`/${consoleLayout(family).headampId(input)}/gain`)
  return {
    input,
    ...(typeof gain === 'number' && Number.isFinite(gain) && { gainDb: gain }),
  }
}
