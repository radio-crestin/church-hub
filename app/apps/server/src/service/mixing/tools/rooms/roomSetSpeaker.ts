import { withPositionCheck } from './withPositionCheck'
import { defineTool } from '../../mcp/defineTool'
import { getRoom } from '../../rooms/getRoom'
import { requireRoom } from '../../rooms/requireRoom'
import { COORDINATES, roomIdInput, speakerInput } from '../../rooms/schemas'
import { upsertSpeaker } from '../../rooms/upsertSpeaker'

export const roomSetSpeakerTool = defineTool({
  name: 'room_set_speaker',
  description: `Add or change a speaker in the room. With an existing id only the given fields change; without one the id is made from the name (so calling again with the same name changes it). ${COORDINATES} aimDeg: 0 = pointing straight into the room (toward +y), positive = turned toward +x (right), negative = left. output says which mix drives it: pick it from room_list_outputs (it reads the console's routing) and confirm with the user. Several speakers may share one mix; they are then measured and tuned together (sharedOutput in the result).`,
  input: speakerInput.extend({ roomId: roomIdInput }),
  permission: 'mixing.setup',
  run: ({ roomId, ...speaker }) => {
    const id = requireRoom(roomId).id
    const saved = upsertSpeaker(id, speaker)
    return withPositionCheck(saved, getRoom(id), saved.id)
  },
})
