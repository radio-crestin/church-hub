import { join } from 'node:path'
import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { requireRunning } from './requireRunning'
import { atArg, stageArg } from './schemas'
import { toEngineStage } from './toEngineStage'
import { broadcastDir } from '../../broadcast/broadcastDir'
import { engineNode, nodeOf } from '../../broadcast/config/nodeOf'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'
import { slugify } from '../../slugify'

const stageName = (stage: z.infer<typeof stageArg>) =>
  typeof stage === 'string' ? stage : `after-${stage.after}`

export const broadcastRecordTool = defineTool({
  name: 'broadcast_record',
  description:
    'Records one point of the running broadcast mix (a channel, group, effects bus or the Master; before its inserts, ' +
    "after one of them, after its fader, or what the monitor hears) for some seconds to a WAV in the app's data, and " +
    'measures it: peak, RMS, LUFS, true peak and any frames dropped. Answers when it is done.',
  input: z.object({
    mixer: mixerArg,
    at: atArg,
    stage: stageArg.optional(),
    seconds: z.number().min(0.5).max(600),
  }),
  permission: 'mixing.control',
  run: ({ mixer, at, stage = 'output', seconds }) => {
    const mixerId = virtualMixerId(mixer)
    requireRunning(mixerId)
    const node = nodeOf(readBroadcast(mixerId).config, at)
    const iso = new Date().toISOString().replace(/[:.]/g, '-')
    const path = join(
      broadcastDir('recordings'),
      `${iso}-${slugify(node.name)}-${stageName(stage)}.wav`,
    )
    return callBroadcast(
      'record',
      { node: engineNode(node), stage: toEngineStage(stage), seconds, path },
      (seconds + 20) * 1000,
    )
  },
})
