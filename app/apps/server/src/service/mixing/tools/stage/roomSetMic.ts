import { z } from 'zod'

import { checkedStage } from './checkedStage'
import {
  AIM,
  APPEND_NOTE,
  INPUT,
  micTypeSchema,
  NOTES_FIELD,
  polarPatternSchema,
  stageInputSchema,
  vec3Schema,
} from './stageInputs'
import { writerName } from './writerName'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { setStageMic } from '../../stage'
import { roomIdField } from '../performers/performerInputs'

export const roomSetMicTool = defineTool({
  name: 'room_set_mic',
  description: `Add or change a mic on the stage. Name it the way the team does ("Kick in", "Vocal Ana", "Amvon"). Without an id the id is made from the name; with an id only the given fields change. sourceId = the instrument or person it points at (room_set_source); several mics may share a source (kick in + out) and are then checked for polarity and time together (room_find_input). profileId = its model in the mic library (equipment_mic_library: SM58, e609, Beta 91A… or a profile of the user's): model, type and pattern come from it, and room_find_input then gives its response, a starting EQ and its nulls. ${INPUT} ${AIM}`,
  input: z.object({
    roomId: roomIdField,
    id: z
      .string()
      .max(200)
      .min(1)
      .optional()
      .describe('The mic to change; leave out to add one'),
    name: z.string().max(200).trim().min(1).optional(),
    profileId: z
      .string()
      .max(200)
      .min(1)
      .nullable()
      .optional()
      .describe(
        'Mic library id or profile id, e.g. "shure-sm58"; null unlinks',
      ),
    model: z.string().max(200).min(1).nullable().optional(),
    micType: micTypeSchema.nullable().optional(),
    pattern: polarPatternSchema.nullable().optional(),
    position: vec3Schema.optional(),
    aimDeg: z.number().finite().optional(),
    tiltDeg: z.number().min(-90).max(90).optional(),
    sourceId: z
      .string()
      .max(200)
      .min(1)
      .nullable()
      .optional()
      .describe('The source it is aimed at; null unlinks'),
    input: stageInputSchema.nullable().optional(),
    notes: z.string().max(5000).optional().describe(NOTES_FIELD),
    appendNote: z.string().max(5000).min(1).optional().describe(APPEND_NOTE),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, ...input }, caller) => {
    const room = requireRoom(roomId)
    const { mic, notesBefore } = setStageMic(room.id, input, writerName(caller))
    return checkedStage(room.id, mic, {
      given: input.notes,
      before: notesBefore,
      after: mic.notes,
    })
  },
})
