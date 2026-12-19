import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'
import {
  HARD_MAX_DB,
  HARD_MAX_NOTCHES,
  MAX_STEP_DB,
  RING_OUT_DEFAULTS,
} from '../../ringout/engine/types'
import { ringOutView } from '../../ringout/run/ringOutView'
import {
  RING_OUT_TIMEOUT_MS,
  startRingOut,
} from '../../ringout/run/startRingOut'
import { roomIdInput } from '../../rooms/schemas'

export const ringoutRunTool = defineTool({
  name: 'ringout_run',
  description: `Ring out one mic into one speaker mix: raise the mic's send into the mix (its channel fader for the main) or the mix's own fader in small steps, listen on the console's analyser after each, and the moment a frequency rings pull the gain back and put a narrow notch on that mix's EQ; stop at the limit, when a ring would need more notches than allowed, at the first ring with stopAtFirstRing, or on the safety stop (the mic's meter too high: the gain goes straight back to where it started). Hard limits: never above ${HARD_MAX_DB} dB, never more than ${MAX_STEP_DB} dB a step, at most ${HARD_MAX_NOTCHES} notches, ${RING_OUT_TIMEOUT_MS / 60000} minutes. Only with the user's go-ahead (userAgreed): it gets loud, so the room should be empty and the user should have hearing protection. Refused while a service is live, while a recording, a playback, a measurement or another ring-out runs. Backs the console up first; every write is one change set, and ringout_undo puts the gain and the EQ back. What the mic hears before the first raise (hum, a fan) is no ring unless the gain lifts it: those come back as notRings. The result goes into the room's notes and the notes of the mic on that channel.`,
  input: z.object({
    userAgreed: z
      .boolean()
      .default(false)
      .describe(
        'The user said yes to raising the levels, knows it can howl briefly, and has hearing protection',
      ),
    micChannel: z
      .number()
      .int()
      .min(1)
      .max(40)
      .describe("The open mic's channel (its meter is the safety stop)"),
    into: z
      .union([z.literal('main'), z.number().int().min(1).max(16)])
      .describe(
        'The mix it is rung out into: a bus number (the wedge\'s) or "main"',
      ),
    raise: z
      .enum(['send', 'output'])
      .default('send')
      .describe(
        "send: the mic's send into the bus (its channel fader for the main); output: the mix's own fader",
      ),
    maxDb: z
      .number()
      .max(HARD_MAX_DB)
      .default(RING_OUT_DEFAULTS.maxDb)
      .describe('Never raise above this, dB'),
    stepDb: z
      .number()
      .min(0.25)
      .max(MAX_STEP_DB)
      .default(RING_OUT_DEFAULTS.stepDb),
    backOffDb: z.number().min(3).max(20).default(RING_OUT_DEFAULTS.backOffDb),
    maxLevelDbfs: z
      .number()
      .max(-1)
      .default(RING_OUT_DEFAULTS.maxLevelDbfs)
      .describe(
        "Safety stop: the mic's meter above this sends the gain back to the start",
      ),
    maxNotches: z
      .number()
      .int()
      .min(1)
      .max(HARD_MAX_NOTCHES)
      .default(RING_OUT_DEFAULTS.maxNotches),
    finish: z
      .enum(['safe', 'start'])
      .default('safe')
      .describe(
        '"safe": leave the gain 3 dB under the most it reached without ringing; "start": put it back',
      ),
    stopAtFirstRing: z
      .boolean()
      .default(false)
      .describe(
        'Stop raising at the first ring: back off, notch it, and end there (a quiet first look)',
      ),
    roomId: roomIdInput,
    wait: z
      .boolean()
      .default(true)
      .describe(
        'Wait for the result (up to 3 minutes); false returns at once (ringout_status follows it, ringout_stop stops it)',
      ),
  }),
  permission: 'mixing.control',
  run: async (input, caller) => {
    if (!input.userAgreed) {
      throw new MixingInputError(
        'A ring-out gets loud: tell the user what it does (raises the gain until it howls, then notches), check the room is empty and they have hearing protection, and pass userAgreed: true once they say yes',
      )
    }
    const run = await startRingOut(
      {
        micChannel: input.micChannel,
        into:
          input.into === 'main'
            ? { kind: 'main' }
            : { kind: 'bus', number: input.into },
        raise: input.raise,
        roomId: input.roomId,
        limits: {
          maxDb: input.maxDb,
          stepDb: input.stepDb,
          backOffDb: input.backOffDb,
          maxLevelDbfs: input.maxLevelDbfs,
          maxNotches: input.maxNotches,
          finish: input.finish,
          stopAtFirstRing: input.stopAtFirstRing,
        },
      },
      caller,
    )
    if (input.wait) {
      return { ...ringOutView(await run.done), undoWith: 'ringout_undo' }
    }
    run.done.catch((error) =>
      mixingLogger.error('A ring-out failed', { error: String(error) }),
    )
    return {
      ...ringOutView(run.record),
      progress: run.progress,
      stopWith: 'ringout_stop',
      followWith: 'ringout_status',
    }
  },
})
