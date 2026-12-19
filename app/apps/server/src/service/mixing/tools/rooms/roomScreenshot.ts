import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { ToolImage } from '../../mcp/types'
import { predictRoomView } from '../../measure/acoustics/predictRoomView'
import { overlayFacts } from '../../rooms/overlay/overlayFacts'
import {
  OVERLAYS,
  type OverlayAcoustics,
} from '../../rooms/overlay/overlayTypes'
import { roomOverlay } from '../../rooms/overlay/roomOverlay'
import { VIEW_PRESETS } from '../../rooms/render/cameraPresets'
import { findHighlight } from '../../rooms/render/findHighlight'
import { renderRoomView } from '../../rooms/render/renderRoomView'
import { roomCamera } from '../../rooms/render/roomCamera'
import { requireRoom } from '../../rooms/requireRoom'
import { requireSpeaker } from '../../rooms/requireSpeaker'
import { roomGeometry } from '../../rooms/roomGeometry'
import { roomIdInput } from '../../rooms/schemas'

const side = (fallback: number) =>
  z
    .number()
    .int()
    .min(320)
    .max(2048)
    .default(fallback)
    .describe(`Pixels (default ${fallback})`)

export const roomScreenshotTool = defineTool({
  name: 'room_screenshot',
  description:
    "Look at the room as a 3D view from any angle: one PNG with the walls facing away cut away, speakers as boxes turned to their aim, mic positions as balls, names on badges. Use it to check the model against the room's pictures, to explain placement, and before suggesting speaker or mic moves. view: front/back/left/right = facing that wall from the opposite side, top = plan (front wall at the top), iso (default) = from behind and to the right, above the room, mix-position = from a mic position (micPositionId, default the primary) at ear height facing the front wall. azimuthDeg (0 = from behind the listening position, 90 = from the right), elevationDeg and distanceM override a preset or give a free camera. overlay draws an acoustic view from the predicted acoustics (room_acoustics_map; the prediction can take a minute), with its legend in the picture: reflections = a speaker's (speakerId) predicted early reflection paths to the mic position it serves, bass = a floor heat map at listening height of the predicted bass spread (bassMap spread) or of one mode's pressure (bassMap = its index) with suggested smoother seat or sub places, reverb = surfaces tinted by absorption at an octave band (band) and each speaker's critical distance as a ring. The result says the camera, what is shown and the overlay with its legend (the colour scale and its units).",
  input: z.object({
    roomId: roomIdInput,
    view: z
      .enum(VIEW_PRESETS)
      .optional()
      .describe(
        'Camera preset (default iso, or a free camera when azimuthDeg/elevationDeg are given)',
      ),
    azimuthDeg: z
      .number()
      .finite()
      .optional()
      .describe(
        'Around the room: 0 = from behind the listening position facing the front wall, 90 = from the right, 180 = from the front; with mix-position, turns the look (positive = right)',
      ),
    elevationDeg: z
      .number()
      .min(-90)
      .max(90)
      .optional()
      .describe(
        'Above the horizon: 0 level, 90 straight down; with mix-position, tilts the look',
      ),
    distanceM: z
      .number()
      .positive()
      .optional()
      .describe(
        "From the room's centre in metres; default: the room fills the picture",
      ),
    micPositionId: z
      .string()
      .min(1)
      .optional()
      .describe('mix-position: which mic position to look from'),
    overlay: z
      .enum(OVERLAYS)
      .default('none')
      .describe('An acoustic view to draw over the room (default none)'),
    speakerId: z
      .string()
      .min(1)
      .optional()
      .describe(
        'reflections: whose reflections (default: the first speaker that has any)',
      ),
    bassMap: z
      .union([z.literal('spread'), z.number().int().min(0)])
      .default('spread')
      .describe(
        'bass: "spread" (default: how evenly 25-120 Hz is heard over the floor) or a mode index (0 = the lowest) for its pressure',
      ),
    band: z
      .number()
      .int()
      .min(0)
      .max(5)
      .default(2)
      .describe(
        'reverb: octave band 0 = 125 Hz, 1 = 250, 2 = 500 (default), 3 = 1 kHz, 4 = 2 kHz, 5 = 4 kHz',
      ),
    labels: z
      .boolean()
      .default(true)
      .describe('Names on every item (default true)'),
    highlight: z
      .string()
      .min(1)
      .optional()
      .describe(
        'A speaker, mic position or surface id to show selected, with its name',
      ),
    width: side(1280),
    height: side(800),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({
    roomId,
    labels,
    highlight: wanted,
    width,
    height,
    overlay: kind,
    speakerId,
    bassMap,
    band,
    ...request
  }) => {
    const room = requireRoom(roomId)
    const geometry = roomGeometry(room)
    if (!geometry) {
      throw new MixingInputError(
        'This room has neither a 3D model nor dimensions yet: use room_set_geometry or room_update',
      )
    }
    const camera = roomCamera(
      geometry,
      room.micPositions,
      request,
      width / height,
    )
    const highlight = wanted ? findHighlight(room, geometry, wanted) : undefined
    const speaker = speakerId ? requireSpeaker(room, speakerId) : undefined
    const overlay =
      kind === 'none'
        ? undefined
        : roomOverlay(
            room,
            await predictRoomView<OverlayAcoustics>(room),
            kind,
            { speaker, bassMap, band },
          )
    const png = await renderRoomView(
      {
        geometry,
        speakers: room.speakers,
        micPositions: room.micPositions,
        markers: [],
      },
      {
        camera,
        width,
        height,
        labels,
        highlight,
        overlay,
        caption: `${room.name} · ${camera.description}`,
      },
    )
    return new ToolImage(
      png,
      JSON.stringify({
        roomId: room.id,
        camera,
        size: `${width}x${height}`,
        shown: {
          speakers: room.speakers.filter((s) => s.position).length,
          micPositions: room.micPositions.length,
          surfaces: geometry.surfaces.length,
          labels,
          ...(highlight && { highlight }),
        },
        overlay: overlayFacts(kind, overlay),
      }),
    )
  },
})
