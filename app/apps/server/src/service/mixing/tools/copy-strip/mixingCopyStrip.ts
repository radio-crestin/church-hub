import { z } from 'zod'

import { copyStripSettings } from './copyStripSettings'
import { STRIP_SECTIONS } from './stripSections'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { mixerArg, reasonArg, stripKeyArg } from '../console/schemas'
import { stripTargetOf } from '../console/stripTargetOf'
import { WRITE_RULES } from '../console/writeRules'

export const mixingCopyStripTool = defineTool({
  name: 'mixing_copy_strip',
  description: `X AIR Edit's Copy and Paste: one strip's settings onto another of the same kind (channel to channel, bus to bus), as one change (one Undo). Sections: config (name, colour, source: console setup), input (polarity, low cut, USB return), gate, eq, comp, sends (sends, fader, pan, main, groups, automix, insert). The preamp's gain stays with its socket. ${WRITE_RULES}`,
  input: z.object({
    from: stripKeyArg,
    to: stripKeyArg,
    sections: z
      .array(z.enum(STRIP_SECTIONS))
      .min(1)
      .describe('Which sections to paste'),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ from, to, sections, reason, mixer }, caller) =>
    copyStripSettings(
      stripTargetOf(from),
      stripTargetOf(to),
      sections,
      writerOf(caller, reason ?? null, mixer),
    ),
})
