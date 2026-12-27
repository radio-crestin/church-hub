import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { engineNode, nodeOf, partOf } from '../../broadcast/config/nodeOf'
import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import type { Stage } from '../../broadcast/types'
import { MixingConflictError } from '../../console/mixingErrors'
import { captureDir } from '../capturePaths'
import type { Capture, TapPoint } from '../types'

/**
 * Points of the virtual mixer that plays, one track each: a channel after its own effects and before its fader (as a
 * solo gives it), a group, an effects bus or the Master as it goes out. Taken beside the mix, so the stream and the
 * monitor's solo stay as they are.
 */
export async function captureVirtual(
  id: string,
  names: string[],
  seconds: number,
): Promise<Omit<Capture, 'id' | 'consoleKey' | 'createdAt'>> {
  if (!broadcastRun().running) {
    throw new MixingConflictError(
      'No virtual mixer is playing, so there is nothing to listen to in one: the person turns it on in Mixer (broadcast_enable).',
    )
  }
  const { config } = readBroadcast()
  const { sampleRate } = await broadcastStatus()
  const dir = captureDir(id)
  mkdirSync(dir, { recursive: true })
  const points = names.map((name) => nodeOf(config, name))
  const tracks = await Promise.all(
    points.map(async (at, i) => {
      const channel = at.node === 'channel'
      const last = partOf(config, at).inserts.length - 1
      const stage: Stage = !channel
        ? 'output'
        : last < 0
          ? 'input'
          : { after: last }
      const path = join(dir, `${String(i + 1).padStart(2, '0')}.wav`)
      await callBroadcast(
        'record',
        { node: engineNode(at), stage, seconds, path },
        (seconds + 20) * 1000,
      )
      const point: TapPoint = channel ? 'pre-fader' : 'mix'
      return { usb: 0, label: at.name, point, track: i + 1, path }
    }),
  )
  return {
    source: 'virtual',
    sampleRate,
    startS: 0,
    durationS: seconds,
    tracks,
    missing: [],
    warnings: [],
  }
}
