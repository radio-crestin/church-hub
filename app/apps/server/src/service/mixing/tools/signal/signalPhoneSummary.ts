import { z } from 'zod'

import { sessionIdArg } from './signalInputs'
import { defineTool } from '../../mcp/defineTool'
import { PHONE_SPEAKER_NOTE } from '../../signal/levels/phoneLevels'
import { micTable } from '../../signal/micTable'
import { getSignalSession } from '../../signal/sessions/getSignalSession'

export const signalPhoneSummaryTool = defineTool({
  name: 'signal_phone_summary',
  description:
    "The line check's table: every mic checked in this session with its level, the level with the preamp gain taken out, how far it sits from the median of its model, its verdict and any outlier note. This is what to give the user at the end, and what to write into the device memory (device_memory_add_observation, topic channel).",
  input: z.object({ sessionId: sessionIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ sessionId }) => {
    const session = getSignalSession(sessionId)
    return {
      sessionId,
      title: session.title,
      checked: session.results.length,
      mics: micTable(session.results),
      ...(session.results.length === 0 && {
        note: 'No checks yet: signal_phone_check records them.',
      }),
      normalisation:
        "normalisedDbfs = activeDbfs - gainDb - trimDb: the level with the channel's preamp gain and digital trim taken out, so mics are comparable. deviationDb compares a mic with the median of the OTHER units of its model (its peers, itself left out), so one weak mic cannot drag the line it is measured against: a mic 7 dB under its twins reads -7, and each twin reads a little above 0.",
      phoneSpeaker: PHONE_SPEAKER_NOTE,
    }
  },
})
