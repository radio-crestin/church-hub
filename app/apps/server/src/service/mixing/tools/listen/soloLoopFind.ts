import { z } from 'zod'

import { passingChanges } from '../../changes/passingChanges'
import { defineTool } from '../../mcp/defineTool'
import { findSoloLoop } from '../../mixAnalysis/listen/solo/findSoloLoop'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const soloLoopFindTool = defineTool({
  name: 'solo_loop_find',
  description:
    "Find which inputs of an X Air its headphones output is cabled into, when solo_buses says the solo doesn't reach this computer: it mutes the solo bus three times for a second and sees which inputs go quiet with it. Something has to play (the main mix, or a soloed strip). Solos nothing and moves no fader, so the hall hears nothing; whoever wears the headphones hears three short gaps. It only tells: with the person's yes, save what it found with device_update {soloLoop: {channels}}.",
  input: z.object({
    deviceId: deviceIdArg,
    personAgreed: z
      .boolean()
      .default(false)
      .describe(
        'The person said yes to it now, while the headphones are in use or a service is live. Never without asking them',
      ),
  }),
  permission: 'mixing.control',
  run: async ({ deviceId, personAgreed }, caller) => {
    checkDeviceId(deviceId)
    const found = await passingChanges(() =>
      findSoloLoop(
        { userId: caller.userId, agent: caller.agent },
        personAgreed,
      ),
    )
    return {
      ...found,
      next:
        found.channels.length > 0
          ? 'Tell the person which inputs it is and what to put right on them; with their yes, device_update {soloLoop: {channels}}.'
          : 'No input follows the headphones. Either nothing plays now, the headphones knob is down, or there is no cable: from the headphones output into one or two free inputs, muted and off the main mix.',
    }
  },
})
