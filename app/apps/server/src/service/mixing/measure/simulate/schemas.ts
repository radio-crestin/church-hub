import { z } from 'zod'

/** measure_speakers' simulation fields (SimulationOverrides). */
export const simulationOverridesInput = z
  .object({
    seed: z.number().int().min(0).optional(),
    noiseDbfs: z
      .number()
      .min(-140)
      .max(-20)
      .optional()
      .describe("The mic's noise, RMS (default -75 dBFS)"),
    rt60: z
      .number()
      .min(0.05)
      .max(10)
      .optional()
      .describe("Reverberation time (s; default the room's predicted RT60)"),
    latencyMs: z
      .number()
      .min(0)
      .max(200)
      .optional()
      .describe("The sound card's latency (default 3 ms)"),
    extraDelayMs: z
      .number()
      .min(0)
      .max(200)
      .optional()
      .describe('A delay on the speaker, on top of its distance'),
    polarity: z
      .union([z.literal(1), z.literal(-1)])
      .optional()
      .describe('-1: the speaker is wired inverted'),
    gainDb: z.number().min(-40).max(20).optional(),
    distanceM: z
      .number()
      .min(0.1)
      .max(200)
      .optional()
      .describe('Default: from the speaker and mic positions, else 2.5 m'),
    highpassHz: z
      .number()
      .min(10)
      .max(2000)
      .nullable()
      .optional()
      .describe(
        "The speaker's low end (default 55 Hz, a sub's 25); null for none",
      ),
    lowpassHz: z
      .number()
      .min(40)
      .max(20000)
      .nullable()
      .optional()
      .describe(
        "The speaker's top end (default a sub's 110 Hz, none otherwise); null for none",
      ),
    reflections: z
      .boolean()
      .optional()
      .describe(
        "First-order reflections off the room's walls, floor and ceiling (default true; needs its dimensions and the speaker's position)",
      ),
  })
  .strict()
