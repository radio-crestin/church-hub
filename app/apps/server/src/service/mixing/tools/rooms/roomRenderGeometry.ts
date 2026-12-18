import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { ToolImage } from '../../mcp/types'
import { positionWarnings } from '../../rooms/positionWarnings'
import { renderRoomModel } from '../../rooms/render/renderRoomModel'
import { requireRoom } from '../../rooms/requireRoom'
import { roomGeometry } from '../../rooms/roomGeometry'
import { roomIdInput, vec3Input } from '../../rooms/schemas'

export const roomRenderGeometryTool = defineTool({
  name: 'room_render_geometry',
  description:
    "Draw the room's 3D model (or its plain box when it only has dimensions) with its speakers (aim lines) and mic positions: two cut-away 3D views, a plan coloured by ceiling height and a side section, as one PNG. Use it after room_set_geometry to compare the shape with the room's pictures (room_read_image). markers adds labelled points, e.g. reflection points to treat. To see the room from any angle: room_screenshot.",
  input: z.object({
    roomId: roomIdInput,
    markers: z
      .array(z.object({ label: z.string().min(1), position: vec3Input }))
      .optional()
      .describe('Labelled points to show, {label, position:{x,y,z}} in metres'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ roomId, markers }) => {
    const room = requireRoom(roomId)
    const geometry = roomGeometry(room)
    if (!geometry) {
      throw new MixingInputError(
        'This room has neither a 3D model nor dimensions yet: use room_set_geometry or room_update',
      )
    }
    const png = await renderRoomModel(
      {
        geometry,
        speakers: room.speakers,
        micPositions: room.micPositions,
        markers: markers ?? [],
      },
      room.name,
    )
    const warnings = positionWarnings(room)
    return new ToolImage(
      png,
      JSON.stringify({
        roomId: room.id,
        stats: geometry.stats,
        ...(warnings.length > 0 && { positionWarnings: warnings }),
      }),
    )
  },
})
