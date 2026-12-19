import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listRooms } from '../../rooms/listRooms'

export const roomListTool = defineTool({
  name: 'room_list',
  description:
    'The rooms (id, name, last change, counts of speakers, mic positions, pictures and measurements) and which one the active console mixes in (active). Start any room or measurement work here, to find the room the user is in.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listRooms(),
})
