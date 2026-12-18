import { z } from 'zod'

import { withPositionCheck } from './withPositionCheck'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { compileGeometry } from '../../rooms/geometry'
import { geometrySummary } from '../../rooms/geometrySummary'
import { requireRoom } from '../../rooms/requireRoom'
import {
  COORDINATES,
  ceilingSectionInput,
  extraSurfaceInput,
  point2Input,
  roomIdInput,
  wallSpecInput,
} from '../../rooms/schemas'
import { setGeometry } from '../../rooms/setGeometry'

const GEOMETRY_GUIDE =
  'How to model a room: floor = its corners in order around the room (x/y, metres). ceiling = flat pieces that together cover the floor exactly once; each piece lists its corners with the ceiling height z at that corner, so a slope is a piece whose corners have different z, and a split level is two pieces at different heights sharing an edge (the vertical step between them is added for you). A piece must be flat: split a warped area into triangles. walls[i] names and describes the wall on floor edge i (corner i → i+1); unnamed walls are named from the side they stand on. extraSurfaces = other flat reflectors (a desk top, a glass door, a balcony front) as 3D corner lists. Materials are free text ("plaster", "glass", "wood", "carpet", "concrete", "acoustic panel", "curtain", "brick", "tile") and set how much each surface absorbs.'

export const roomSetGeometryTool = defineTool({
  name: 'room_set_geometry',
  description: `Save the room's 3D model: its real shape (sloped or split-level ceilings, alcoves, angled walls, a balcony) that reflections, room modes, RT60 and the acoustics map use. Build it from the room's pictures (room_read_image) and the few measurements only the user can give (floor size, lowest and highest ceiling, where a slope or step starts); never guess a dimension you can ask for. Then draw it (room_render_geometry) and compare it with the pictures. ${GEOMETRY_GUIDE} ${COORDINATES} The room's dimensions become the model's bounding box. Every problem is reported at once (gaps, overlaps, warped pieces, corners outside the floor). dryRun: true checks without saving; clear: true removes the model.`,
  input: z.object({
    roomId: roomIdInput,
    floor: z
      .array(point2Input)
      .min(3)
      .optional()
      .describe(
        'Floor corners in order, e.g. [{x:0,y:0},{x:12,y:0},{x:12,y:20},{x:0,y:20}]',
      ),
    floorMaterial: z
      .string()
      .min(1)
      .optional()
      .describe('e.g. "wood floor, carpet in the aisle"'),
    walls: z
      .array(wallSpecInput)
      .optional()
      .describe('Per floor edge i (corner i → i+1): {name?, material?}'),
    ceiling: z
      .array(ceilingSectionInput)
      .min(1)
      .optional()
      .describe(
        'Flat ceiling pieces {id, name, outline:[{x,y,z}], material?}, z = the ceiling height at that corner.',
      ),
    extraSurfaces: z
      .array(extraSurfaceInput)
      .optional()
      .describe(
        '{id, name, points:[{x,y,z}], material?}, e.g. a balcony front',
      ),
    source: z
      .string()
      .optional()
      .describe(
        'How you built it: which pictures, which values the user measured, what you estimated',
      ),
    dryRun: z.boolean().optional().describe('Check it without saving'),
    clear: z
      .boolean()
      .optional()
      .describe('Remove the 3D model (the dimensions stay)'),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, dryRun, clear, floor, ceiling, ...rest }) => {
    const room = requireRoom(roomId)
    if (clear) return geometrySummary(setGeometry(room.id, null))
    if (!floor || !ceiling) {
      throw new MixingInputError('Give floor and ceiling (or clear: true)')
    }
    const model = { ...rest, floor, ceiling }
    if (dryRun) {
      const checked = { ...room, geometry: compileGeometry(model) }
      return withPositionCheck(
        { dryRun: true, ...geometrySummary(checked) },
        checked,
      )
    }
    const saved = setGeometry(room.id, model)
    return withPositionCheck(geometrySummary(saved), saved)
  },
})
