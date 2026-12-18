import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removeSpeaker } from '../../rooms/removeSpeaker'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const roomRemoveSpeakerTool = defineTool({
  name: 'room_remove_speaker',
  description:
    "Remove a speaker from the room; returns the room's speakers left.",
  input: z.object({ roomId: roomIdInput, speakerId: z.string().min(1) }),
  permission: 'mixing.setup',
  run: ({ roomId, speakerId }) =>
    removeSpeaker(requireRoom(roomId).id, speakerId),
})
