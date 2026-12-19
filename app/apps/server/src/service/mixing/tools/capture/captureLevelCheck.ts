import { z } from 'zod'

import { pauseEngineInput, withPauseEngineNote } from './pauseEngineInput'
import { checkCaptureLevel } from '../../capture/level/checkCaptureLevel'
import { setupIdInput } from '../../capture/schemas'
import { defineTool } from '../../mcp/defineTool'
import { startOnInput, toTapStart } from '../signal/startOnInput'

export const captureLevelCheckTool = defineTool({
  name: 'capture_level_check',
  description:
    'Listen to a capture setup\'s mic for a few seconds while the user talks or claps at it from about 1 m, or a speaker plays quiet pink noise, and report its level (peak, the level while it sounded, the noise floor) with a verdict: no-signal, too-low, low, ok, hot, clipping, or unsteady. A "mixer" setup is read on the console\'s input meter of its channel (before the fader); a mic heard on another channel instead is named (louderOn), and a preamp gain for a -18 dBFS peak is suggested (apply it with capture_configure_mixer_input gainDb). An interface setup ("usb-interface") is recorded through the computer\'s sound card, on the setup\'s input: the audio process joins the card\'s stream when Host FX, a recording or a monitor has it open, so nothing is stopped for it; its gain is set by hand on the interface, so the change to make is reported (gainChangeDb) and named in the advice. For a timed test ("clap steadily for 8 s"), pass startOn instead of asking in your chat and then calling this: the prompt goes on the phone page (signal_phone_start), the user taps, and the listening starts from the tap (after its countdown) in this same call; startedAfterTapMs says how late. Kept as the setup\'s last level check.',
  input: z.object({
    setupId: setupIdInput,
    seconds: z
      .number()
      .min(0.5)
      .max(30)
      .default(3)
      .describe('How long to listen'),
    startOn: startOnInput
      .optional()
      .describe(
        'Show a one-button prompt on the phone page and listen from the tap instead of from this call',
      ),
    simulate: z
      .object({
        levelDbfs: z.number().describe('The level the mic reads'),
        noiseFloorDbfs: z
          .number()
          .optional()
          .describe('The mic with nothing on it (default 40 dB under)'),
      })
      .optional()
      .describe(
        'Dry run: the mic reads this level (no console or sound card needed)',
      ),
    pauseEngine: pauseEngineInput,
  }),
  permission: 'mixing.control',
  run: async ({ setupId, startOn, pauseEngine, ...options }, caller) =>
    withPauseEngineNote(
      await checkCaptureLevel(setupId, {
        ...options,
        ...(startOn && { startOn: toTapStart(startOn) }),
        abort: caller.signal,
      }),
      pauseEngine,
    ),
})
