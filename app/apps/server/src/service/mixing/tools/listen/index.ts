import { listenTool } from './listen'
import { mixingClearSoloTool } from './mixingClearSolo'
import { mixingListenTool } from './mixingListen'
import { soloBusesTool } from './soloBuses'
import { soloLoopFindTool } from './soloLoopFind'

/** Hearing a strip through the console's solo loop, Listen on the phones and Clear solo. */
export const listenTools = [
  listenTool,
  mixingListenTool,
  mixingClearSoloTool,
  soloBusesTool,
  soloLoopFindTool,
] as const
