import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { predictRoomView } from '../../measure/acoustics/predictRoomView'
import { requireRoom } from '../../rooms/requireRoom'
import {
  dimensionsInput,
  MAX_ROOM_SIZE_M,
  roomIdInput,
  vec3Input,
} from '../../rooms/schemas'
import type { Room } from '../../rooms/types'

/**
 * A room as room_get returns it, its sizes and points held to a saved room's
 * bounds (the acoustics run in the audio process); the rest is kept as given.
 */
const inlineRoomInput = z
  .looseObject({
    name: z.string().min(1).default('Unsaved room'),
    dimensions: dimensionsInput.optional(),
    geometry: z
      .looseObject({
        surfaces: z
          .array(z.looseObject({ points: z.array(vec3Input).min(3) }))
          .min(1)
          .max(500),
        stats: z.looseObject({
          volumeM3: z
            .number()
            .positive()
            .max(MAX_ROOM_SIZE_M ** 3)
            .optional(),
        }),
      })
      .optional(),
    speakers: z
      .array(z.looseObject({ position: vec3Input.nullable().optional() }))
      .max(64)
      .default([]),
    micPositions: z
      .array(z.looseObject({ position: vec3Input }))
      .max(64)
      .default([]),
  })
  .describe(
    'The room to analyse instead of the saved one (as room_get returns it), e.g. with placements not saved yet',
  )

export const roomAcousticsMapTool = defineTool({
  name: 'room_acoustics_map',
  description:
    "The room's predicted acoustics as data to draw over its plan and 3D model (the app's room views): what room_predict_acoustics finds (modes, each speaker's early reflections with their reflection points, RT60, placement advice) plus each surface's absorption and scattering per octave band, the lowest modes' pressure and the predicted bass spread over the floor at listening height, the ray-traced reverberation decay, and per speaker the energy-time curve, clarity (C50, C80), direct-to-reverberant ratio and critical distance at the position it serves (decay and those per-speaker figures are null and empty when no ray tracer ran: view.traced). Pass `room` to analyse placements that are not saved yet.",
  input: z.object({ roomId: roomIdInput, room: inlineRoomInput.optional() }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId, room }) =>
    predictRoomView(room ? (room as unknown as Room) : requireRoom(roomId)),
})
