import { activeInput } from './activeInput'
import { defineTool } from '../../mcp/defineTool'
import { createRoom } from '../../rooms/createRoom'
import { roomCreateInput } from '../../rooms/schemas'
import { setActiveRoom } from '../../rooms/setActiveRoom'

export const roomCreateTool = defineTool({
  name: 'room_create',
  description:
    "Add a room: a space the church mixes in (the main hall, a youth room, a rehearsal room), with its size, materials, speakers, measurement-mic positions, pictures and measurements; its memory (room_memory_get) keeps the dated observations. Check room_list first so you don't add one twice. Returns the room with its id (made from the name).",
  input: roomCreateInput.extend({ active: activeInput }),
  permission: 'mixing.setup',
  run: ({ active, ...input }) => {
    const room = createRoom(input)
    if (active) setActiveRoom(room.id)
    return room
  },
})
