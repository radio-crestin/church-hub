import { z } from 'zod'

/** AI Mixing's deviceId: Church Hub drives one console at a time, so it is only checked to be that one. */
export const deviceIdArg = z
  .string()
  .optional()
  .describe(
    "The console's id (osc_list_devices). Omit it: Church Hub works with the one chosen console (get_active_device)",
  )

/** How AI Mixing named a console's kind: `mock` is Church Hub's practice mixer. */
export const deviceTypeArg = z
  .enum(['auto', 'x32', 'xair', 'mock', 'practice'])
  .default('auto')
  .describe(
    'auto (ask the address which console answers), x32 (Behringer X32 or Midas M32), xair (XR12/16/18, MR18), or practice (Church Hub\'s offline X32, also "mock")',
  )

export const portArg = z
  .number()
  .int()
  .min(1)
  .max(65535)
  .optional()
  .describe('UDP port. Defaults: 10023 for an X32, 10024 for an X Air')

/** Which mixer a console write is for (list_mixers); these tools write to the connected console only. */
export const mixerArg = z
  .object({
    kind: z.enum(['console', 'virtual']),
    id: z.string().describe("The console's id, or `virtual`"),
  })
  .optional()
  .describe(
    'The mixer it is for (list_mixers): the connected console when omitted. Another console is refused (connect it first); the virtual mixer has its own tools.',
  )

export const reasonArg = z
  .string()
  .max(500)
  .optional()
  .describe(
    'What the change is for, in a few words, shown in the change log: "lead vocal harsh", "pastor asked for more piano"',
  )

export const mixParamValueSchema = z
  .union([z.boolean(), z.number(), z.string()])
  .describe(
    "true or false for a switch (on is unmuted, phantom, eq/on), dB for levels and gains, Hz, ms, or the console's own name of a choice (HP12, PEQ, HALL)",
  )

export const stripKeyArg = z
  .string()
  .describe(
    'The strip, by its key: `channel:3`, `auxin:1`, `fxreturn:2`, `bus:1`, `fxsend:1` (X Air), `matrix:1` (X32), `dca:1` or `main`',
  )

/** A strip section's side-chain filter (the gate's key filter, the compressor's de-essing band). */
export const sideChainFilterSchema = z
  .object({
    on: z.boolean().optional(),
    type: z
      .string()
      .optional()
      .describe("The filter's type as the console names it"),
    f: z.number().optional().describe('Hz'),
  })
  .optional()
