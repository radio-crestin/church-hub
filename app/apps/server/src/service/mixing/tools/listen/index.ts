import { listenTool } from './listen'
import { mixingClearSoloTool } from './mixingClearSolo'
import { mixingListenTool } from './mixingListen'

/** Hearing a strip through the console's solo loop, Listen on the phones and Clear solo. */
export const listenTools = [
  listenTool,
  mixingListenTool,
  mixingClearSoloTool,
] as const
