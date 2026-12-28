import { z } from 'zod'

/** The sound inputs that go into a virtual mixer (mixer_inputs). */
export const inputsArg = z.array(
  z.object({
    device: z
      .string()
      .min(1)
      .describe(
        'A sound input of this computer, by id or name (mixer_inputs), or "console" for the connected console over USB',
      ),
    input: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe("One of the card's inputs, 1-based; default: all it lists"),
    name: z
      .string()
      .min(1)
      .optional()
      .describe("What the channel is called; default: the input's own name"),
  }),
)
