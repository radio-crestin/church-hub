import { defineTool } from '../../mcp/defineTool'
import { linkMeasurement } from '../../rooms/linkMeasurement'
import { requireRoom } from '../../rooms/requireRoom'
import { measurementInput, roomIdInput } from '../../rooms/schemas'

export const roomLinkMeasurementTool = defineTool({
  name: 'room_link_measurement',
  description:
    "Add a measurement to the room's history, or change the one with this id. measure_speakers does it itself; use this for a measurement made another way, or to add your summary of what one showed.",
  input: measurementInput.extend({ roomId: roomIdInput }),
  permission: 'mixing.setup',
  run: ({ roomId, ...link }) => linkMeasurement(requireRoom(roomId).id, link),
})
