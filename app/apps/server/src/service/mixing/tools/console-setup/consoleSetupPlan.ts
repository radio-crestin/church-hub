import { z } from 'zod'

import { inputSchema, performerSchema } from './setupInputs'
import {
  compactSetup,
  proposeSetup,
  setupNotesInEnglish,
} from '../../console-setup'
import { defineTool } from '../../mcp/defineTool'
import { roomIdField } from '../performers/performerInputs'
import { writerName } from '../stage/writerName'

export const consoleSetupPlanTool = defineTool({
  name: 'console_setup_plan',
  description:
    "Plan the whole console the way a front-of-house and monitor engineer would (playbook \"console-setup\"): channel order, names, colours and icons, stereo links, starting HPF, EQ, gate and compressor per source, pans, monitor mixes (pre-fader), X32 subgroups, the effects (a vocal plate, drum room, vocal delay or hall, only those something on stage sends to) with named, filtered returns, DCAs, mute groups, a de-esser and wedge GEQs where the slots allow, and a protection limiter on the main and on each monitor bus. With hostFx (by default while the Host FX engine runs) the vocal plate, vocal delay and drum room run on the computer: plan.hostFx lists each with its host_fx_routing_apply and host_fx_add arguments, added when the setup is applied and removed by undo, the console's plate kept as the fallback. With the PA on buses (the room's speakers) houseTap switches the channels' pre-fader sends to them to post-fader. It never sets preamp gain, phantom power, channel faders or mutes: gainsFrom suggests the gains from a recording, as manual steps. On a console in use it keeps the user's work: channels outside the inputs, named DCAs, buses and effects, hand-tuned processing and a performer's wired mix. The inputs come from the stage (mics and DIs on channels, who sings on them) and the named channels unless you pass them. Nothing changes on the console: it returns a setupId, the warnings and manual steps to tell the user first, a short plan and the diff against the console now, one line per strip with the high-risk lines first (marked !). The user reviews and applies it in Mixing › Settings › Console setup; verbose returns the whole plan and the diff field by field.",
  input: z.object({
    roomId: roomIdField,
    inputs: z
      .array(inputSchema)
      .max(100)
      .optional()
      .describe(
        "The input list; default: the stage's mics and DIs on channels, then the named channels",
      ),
    performers: z
      .array(performerSchema)
      .max(100)
      .optional()
      .describe(
        "Who gets a monitor mix; default: the stage's performers with their monitors, else a wedge per singer",
      ),
    reorder: z
      .boolean()
      .optional()
      .describe(
        'Put the inputs in stage order by re-patching channel sources. Default true on an X32 with no kept monitor mix, false on X Air. A moved input takes its sends, fader, mute and processing along; saved mixes that name channels by number then need updating',
      ),
    subgroups: z
      .boolean()
      .optional()
      .describe(
        'X32: drum, vocal, BGV and instrument subgroups where buses are left (default true)',
      ),
    tempoBpm: z
      .number()
      .min(40)
      .max(240)
      .optional()
      .describe('Tempo for the vocal delay (a quarter note)'),
    matrices: z
      .array(
        z.object({
          name: z.string().max(200).trim().min(1),
          kind: z.enum(['fill', 'record']),
        }),
      )
      .max(100)
      .optional()
      .describe(
        'X32 matrix outputs fed from the main mix, for fills or a recorder',
      ),
    processing: z
      .enum(['keep', 'replace', 'fill-empty'])
      .optional()
      .describe(
        'Channel HPF, EQ and dynamics: keep leaves a processed channel as it is, fill-empty sets only what is off, replace writes the starting points. Narrow EQ cuts (Q 6+) always stay. Default: keep on a named channel, replace on a blank one',
      ),
    keepExisting: z
      .union([
        z.boolean(),
        z.object({
          dcas: z.boolean().optional(),
          fx: z.boolean().optional(),
          buses: z.boolean().optional(),
        }),
      ])
      .optional()
      .describe(
        'Keep what the user set up (default true for each): named DCAs, FX slots in use, named buses. false plans them again, e.g. after an earlier setup',
      ),
    ambienceSends: z
      .literal('off')
      .optional()
      .describe(
        "Turn off an ambience or audience mic's sends to the monitor buses. Only when the user asks (the warnings say when it feeds them)",
      ),
    hostFx: z
      .boolean()
      .optional()
      .describe(
        "Run the vocal plate, vocal delay and drum room on the computer (Host FX), keeping the console's plate as the fallback (its return muted). Default: while the Host FX engine runs; false for a service without the computer. X Air: each returns on the FX return of the slot it replaces (it plays a USB pair instead of FX N), else on a spare slot's or the aux return when it is free (unnamed, no USB, muted or down, no sends), else on two channels; X32: on two free channels from the top. Never on channels or returns in use. Applying the setup adds them; undo removes them",
      ),
    houseTap: z
      .literal('POST')
      .optional()
      .describe(
        "With the PA on buses (the room's main, centre, sub and fill speakers' outputs): switch the planned channels' pre-fader sends to those buses to post-fader, their levels kept, so the channel faders move what the room hears. Only when the user asks (the warnings say when they are pre-fader)",
      ),
    gainsFrom: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe(
        'Suggest preamp gains from a recorded event: a recording id, or "newest" for the newest recording of this console (recording_gain_suggestions). gains lists them with the reason, and the manual steps say which to move; apply never writes them',
      ),
    verbose: z
      .boolean()
      .optional()
      .describe(
        'The whole plan and the diff field by field with labels and units, as the app shows it (long). Default: the summary',
      ),
  }),
  permission: 'mixing.setup',
  run: async (
    { roomId, inputs, performers, verbose, gainsFrom, ...options },
    caller,
  ) => {
    const setup = await proposeSetup(
      { roomId, inputs, performers, options, gainsFrom },
      writerName(caller),
    )
    if (!verbose) return compactSetup(setup)
    return {
      setupId: setup.id,
      roomId: setup.roomId,
      status: setup.status,
      ...setupNotesInEnglish(setup),
      skipped: setup.skipped,
      plan: setup.plan,
      diff: setup.diff,
    }
  },
})
