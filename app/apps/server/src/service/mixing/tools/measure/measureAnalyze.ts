import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { analyzeMeasurement } from '../../measure/acoustics/analyzeMeasurement'
import { measurementIdInput } from '../../measure/schemas'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const measureAnalyzeTool = defineTool({
  name: 'measure_analyze',
  description:
    "Analyse a room measurement (every speaker and mic position captured so far): frequency responses (the mic calibration applied when the session has one; results.calibration says which, or that the results are uncalibrated), level matching, arrival times, polarity and the delays that align the speakers (each group at the position it serves, e.g. stage monitors at the performer), measured room modes against the modes of the room's 3D model, RT60 and EDT against the RT60 its materials predict, early reflections matched to the model's surfaces, speaker-boundary dips, sub/main crossover alignment, and suggestions per speaker (PEQ cuts, delay, polarity, gain) and for placement. When a capture was too noisy, a direct sound unclear or an arrival impossible in the room model, the alignment is marked unreliable (alignment.unreliableBecause) and measure_apply_corrections leaves the delays off. Writes results.json into the measurement's folder and adds the measurement to the room's history. Returns the results without their long curves; measure_get_results shows them per speaker.",
  input: z.object({
    roomId: roomIdInput,
    measurementId: measurementIdInput,
    title: z
      .string()
      .min(1)
      .optional()
      .describe("Shown in the room's measurement history"),
    smoothing: z
      .enum(['1/3', '1/6', '1/12', '1/24'])
      .default('1/6')
      .describe('Fractional-octave smoothing of the responses'),
    maxPeqBands: z
      .number()
      .int()
      .min(1)
      .max(6)
      .default(6)
      .describe('Most PEQ bands suggested per speaker'),
    targetCurve: z
      .enum(['flat', 'house'])
      .default('flat')
      .describe('flat, or house: falling 1 dB per octave above 1 kHz'),
    crossoverHz: z
      .number()
      .min(30)
      .max(500)
      .optional()
      .describe('The sub/main crossover in Hz (30-500), when known'),
    transitionHz: z
      .number()
      .positive()
      .optional()
      .describe("Override the room's Schroeder (transition) frequency"),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, measurementId, title, ...options }) =>
    analyzeMeasurement(requireRoom(roomId), measurementId, title, options),
})
