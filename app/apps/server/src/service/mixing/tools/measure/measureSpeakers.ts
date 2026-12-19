import { z } from 'zod'

import { setupIdInput } from '../../capture/schemas'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { allowWhileLiveInput, measurementIdInput } from '../../measure/schemas'
import { simulationOverridesInput } from '../../measure/simulate/schemas'
import { measureSpeakers } from '../../measure/sweep/measureSpeakers'
import { roomIdInput } from '../../rooms/schemas'
import {
  pauseEngineInput,
  withPauseEngineNote,
} from '../capture/pauseEngineInput'
import { reasonArg } from '../console/schemas'

export const measureSpeakersTool = defineTool({
  name: 'measure_speakers',
  description:
    "Measure a room's speakers one at a time at one mic position. For each speaker: the console is routed so only it plays the stimulus channel (that channel labelled TEST SIG and sent to the speaker's mix alone, the mix's processing taken out (a verification keeps its EQ), the strips feeding it and the other speakers' mixes muted), as one change set in the change log; a short -40 dBFS probe sweep sets the level that brings the mic to targetPeakDbfs (never above maxLevelDbfs; a probe stands in for a pink-noise ramp); then a log sine sweep plays on the computer's output while the setup's input records the mic, on one sound card so the recording starts with the sweep. The routing is put back afterwards, whatever happened. Recordings go to the measurement's folder and session.json; arrival times, polarity and the impulse responses come from measure_analyze, which deconvolves them. Speakers fed by the same mix play together: measured once, sharing the capture. Before calling: the room has its speakers (with outputs) and this mic position (room_set_speaker, room_set_mic_position), the capture setup passed capture_level_check, and the user was warned that loud sweeps will play (hearing protection, nobody next to the speakers) and agreed: userAgreed. On the console an agent may not raise a level past the safety guard: when the stimulus channel's fader is down, ask the user to run it. repeats averages several sweeps per speaker. Call again with the same measurementId for more mic positions, then measure_analyze. simulate runs it all without hardware, for trying the tools. Refused while another measurement runs, and while the service is streamed or recorded (OBS or Church Hub) unless the user confirms (allowWhileLive). Cancelling the call stops the sweep and measures no more speakers. On the practice mixer, a setup on its card (\"practice\") records the practice band: for trying the tools only.",
  input: z.object({
    roomId: roomIdInput,
    setupId: setupIdInput,
    micPositionId: z
      .string()
      .min(1)
      .describe('Where the mic stands now (room_set_mic_position)'),
    speakerIds: z
      .array(z.string().min(1))
      .min(1)
      .optional()
      .describe(
        'The speakers to measure, in order; default: every speaker with an output',
      ),
    measurementId: measurementIdInput
      .optional()
      .describe(
        'Continue an earlier measurement (more positions or speakers); omit to start one',
      ),
    kind: z
      .enum(['sweep', 'verification'])
      .default('sweep')
      .describe(
        "verification: re-measure after measure_apply_corrections (the mix's EQ stays in)",
      ),
    stimulus: z
      .object({
        channel: z
          .number()
          .int()
          .min(1)
          .max(32)
          .optional()
          .describe(
            'A free console channel that plays the computer test signal. X Air: it plays a USB return, read from the console; X32: a channel whose source is routed from the card',
          ),
        playbackChannel: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe(
            "X32: the computer output (card channel) the stimulus channel's source is",
          ),
      })
      .default({})
      .describe(
        'Where the test signal enters the console; not needed for speakers on an audio interface output',
      ),
    sweep: z
      .object({
        durationS: z
          .number()
          .min(1)
          .max(30)
          .optional()
          .describe('Sweep length (s); default 5, quiet 20'),
        f1: z.number().min(10).max(200).default(20),
        f2: z.number().min(2000).max(24000).default(20000),
      })
      .default({ f1: 20, f2: 20000 }),
    level: z
      .enum(['normal', 'quiet'])
      .default('normal')
      .describe(
        'quiet: for a hall with neighbours or people in the building. Caps the stimulus at -16 dBFS and aims for a -26 dBFS mic peak, and plays a 20 s sweep to win back the SNR. A given maxLevelDbfs, targetPeakDbfs or sweep.durationS wins',
      ),
    targetPeakDbfs: z
      .number()
      .max(-6)
      .optional()
      .describe('The mic peak the sweep aims for (default -20, quiet -26)'),
    maxLevelDbfs: z
      .number()
      .max(-3)
      .optional()
      .describe(
        'The loudest digital stimulus ever played (default -10, quiet -16)',
      ),
    repeats: z
      .number()
      .int()
      .min(1)
      .max(8)
      .optional()
      .describe(
        'Sweeps per speaker, their recordings averaged: each doubling wins back 3 dB of SNR, for a noisy room (default 1)',
      ),
    simulate: z
      .union([z.boolean(), simulationOverridesInput])
      .default(false)
      .describe(
        "Dry run without hardware (no console, no sound card, no userAgreed): each speaker's impulse response is synthesised from the room (its distance to the mic and the card's latency for the arrival, the first reflections off the room's dimensions, the predicted RT60, the mic's noise), written to the measurement for measure_analyze. An object overrides simulation fields for every speaker",
      ),
    simulateOverrides: z
      .record(z.string(), simulationOverridesInput)
      .optional()
      .describe(
        'Per speaker id, simulation fields for that speaker alone, e.g. {"sub": {"extraDelayMs": 6, "polarity": -1}}',
      ),
    muteOtherSources: z
      .boolean()
      .default(false)
      .describe(
        'Only after the user agreed: mute more than 3 strips feeding the measured mix for the measurement (they are put back after)',
      ),
    userAgreed: z
      .boolean()
      .default(false)
      .describe(
        'Must be true: the user was warned that loud sweeps will play and agreed',
      ),
    allowWhileLive: allowWhileLiveInput,
    pauseEngine: pauseEngineInput,
    reason: reasonArg,
  }),
  permission: 'mixing.control',
  run: async ({ reason, simulate, pauseEngine, ...input }, caller) =>
    withPauseEngineNote(
      await measureSpeakers(
        { ...input, simulate: simulate === true ? {} : simulate },
        writerOf(caller, reason ?? null),
        caller.signal,
      ),
      pauseEngine,
    ),
})
