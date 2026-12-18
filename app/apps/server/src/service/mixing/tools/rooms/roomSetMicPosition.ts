import { withPositionCheck } from './withPositionCheck'
import { defineTool } from '../../mcp/defineTool'
import { getRoom } from '../../rooms/getRoom'
import { requireRoom } from '../../rooms/requireRoom'
import { COORDINATES, micPositionInput, roomIdInput } from '../../rooms/schemas'
import { upsertMicPosition } from '../../rooms/upsertMicPosition'

export const roomSetMicPositionTool = defineTool({
  name: 'room_set_mic_position',
  description: `Add or change a measurement-mic position: where the measurement mic stands for a sweep. Without an id the id is made from the name; a new position needs a name and a position. Mark the main listening spot primary: true (only one stays primary). ${COORDINATES} Ear height seated is about z = 1.2, standing 1.6.`,
  input: micPositionInput.extend({ roomId: roomIdInput }),
  permission: 'mixing.setup',
  run: ({ roomId, ...position }) => {
    const id = requireRoom(roomId).id
    const saved = upsertMicPosition(id, position)
    return withPositionCheck(saved, getRoom(id))
  },
})
