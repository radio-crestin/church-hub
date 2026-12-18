import { z } from 'zod'

import { NOTE_KINDS } from '../../notes'

/** What every sound-note tool tells agents. */
export const NOTES =
  'Sound notes are a conversation between the user and you about how a strip, a singer, a song or a moment sounds ("heard"), how it should sound ("wanted") and what was set and why ("changed"), each with its moment and event; the app shows them on the strip and in the Changes view. Read them before touching a vocal; what the user wrote wins over your own notes.'

export const stripField = z
  .string()
  .min(1)
  .optional()
  .describe(
    'A strip, as Mixing names it: channel:3, auxin:1, fxreturn:1, bus:2, fxsend:1, matrix:1, dca:1, main',
  )

export const songIdField = z
  .number()
  .int()
  .positive()
  .optional()
  .describe('A Church Hub song (its id)')

export const performerIdField = z
  .string()
  .min(1)
  .optional()
  .describe('A performer (Church Hub has no performers yet: kept as given)')

export const bandIdField = z
  .string()
  .min(1)
  .optional()
  .describe('A band (Church Hub has no bands yet: kept as given)')

export const kindField = z.enum(NOTE_KINDS)
