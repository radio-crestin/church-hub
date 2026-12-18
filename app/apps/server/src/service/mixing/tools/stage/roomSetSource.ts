import { z } from 'zod'

import { checkedStage } from './checkedStage'
import {
  APPEND_NOTE,
  NOTES_FIELD,
  sourceKindSchema,
  stageInputSchema,
  vec3Schema,
} from './stageInputs'
import { writerName } from './writerName'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { setStageSource } from '../../stage'
import { roomIdField } from '../performers/performerInputs'

export const roomSetSourceTool = defineTool({
  name: 'room_set_source',
  description:
    "Add or change a sound source on the stage: vocalist, guitar-amp, bass-amp, acoustic-guitar, piano, keys, drum-kit, drum (a kit piece: set partOfId to its kit), di-box, playback, other. Without an id the id is made from the name. It reaches the console through its mics (room_set_mic sourceId) or straight in: inputs = the channels it is DI'd or lined into ({channel}, from room_list_inputs; replaces the list). footprint = floor size in metres; aimDeg = which way it faces (an amp's speaker, a singer's mouth).",
  input: z.object({
    roomId: roomIdField,
    id: z
      .string()
      .max(200)
      .min(1)
      .optional()
      .describe('The source to change; leave out to add one'),
    name: z
      .string()
      .max(200)
      .trim()
      .min(1)
      .optional()
      .describe('"Gtr amp Ana", "Kick", "Vocal Ana", "Keys"'),
    kind: sourceKindSchema.optional(),
    position: vec3Schema.optional(),
    aimDeg: z.number().finite().optional(),
    footprint: z
      .object({
        width: z.number().positive().max(20),
        depth: z.number().positive().max(20),
      })
      .nullable()
      .optional()
      .describe('{width, depth} in metres; null removes it'),
    partOfId: z
      .string()
      .max(200)
      .min(1)
      .nullable()
      .optional()
      .describe('The kit a drum belongs to; null detaches it'),
    inputs: z
      .array(stageInputSchema)
      .max(100)
      .optional()
      .describe(
        'Channels it reaches without a mic (DI, line out); [] removes them',
      ),
    notes: z.string().max(5000).optional().describe(NOTES_FIELD),
    appendNote: z.string().max(5000).min(1).optional().describe(APPEND_NOTE),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, ...input }, caller) => {
    const room = requireRoom(roomId)
    const { source, notesBefore } = setStageSource(
      room.id,
      input,
      writerName(caller),
    )
    return checkedStage(room.id, source, {
      given: input.notes,
      before: notesBefore,
      after: source.notes,
    })
  },
})
