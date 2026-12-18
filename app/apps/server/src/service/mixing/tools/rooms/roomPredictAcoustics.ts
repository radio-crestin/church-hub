import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { ToolImage } from '../../mcp/types'
import { predictAcoustics } from '../../measure/acoustics/predictAcoustics'
import { reflectionMarkers } from '../../measure/acoustics/reflectionMarkers'
import { requireRoomGeometry } from '../../measure/acoustics/requireRoomGeometry'
import { summarizePrediction } from '../../measure/acoustics/summarizePrediction'
import { renderRoomModel } from '../../rooms/render/renderRoomModel'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const roomPredictAcousticsTool = defineTool({
  name: 'room_predict_acoustics',
  description:
    "Predict a room's acoustics from its 3D model (or dimensions) and materials alone, before measuring or to plan moves: room modes (solved for the real shape, sloped and split-level ceilings included) and whether each mic position sits in a node; per speaker the strongest early reflections at the position it serves (which surfaces, where to treat), speaker-boundary dips and coverage from its aim; RT60 from the materials; model-predicted seat and sub positions with smoother bass, and the predicted bass response of each speaker at its position (predictedBass, the data of a chart). With picture (default), returns the room's model drawn with each speaker's strongest first reflection points marked, the data as its text. Room, speakers, positions and placement come first; the modes as the 20 lowest plus a count per third octave, or every one with allModes. Measure to confirm (measure_analyze).",
  input: z.object({
    roomId: roomIdInput,
    rt60: z
      .number()
      .min(0.1)
      .max(5)
      .optional()
      .describe(
        'Assumed low-frequency RT60 in seconds; default: predicted from the materials',
      ),
    allModes: z
      .boolean()
      .default(false)
      .describe(
        'List every mode (can be hundreds in a big or non-rectangular room)',
      ),
    picture: z
      .boolean()
      .default(true)
      .describe(
        'Return the room drawn with the reflection points (the data as its text); false returns the data alone',
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ roomId, rt60, allModes, picture }) => {
    const room = requireRoom(roomId)
    const geometry = requireRoomGeometry(room)
    const prediction = await predictAcoustics(room, rt60)
    const summary = summarizePrediction(prediction, allModes)
    if (!picture) return summary
    const png = await renderRoomModel(
      {
        geometry,
        speakers: room.speakers,
        micPositions: room.micPositions,
        markers: reflectionMarkers(prediction),
      },
      `${room.name}: first reflections`,
    )
    return new ToolImage(png, JSON.stringify(summary, null, 2))
  },
})
