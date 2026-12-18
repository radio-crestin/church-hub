import { roomFindInputTool } from './roomFindInput'
import { roomListInputsTool } from './roomListInputs'
import { roomRemoveMicTool } from './roomRemoveMic'
import { roomRemoveSourceTool } from './roomRemoveSource'
import { roomSetMicTool } from './roomSetMic'
import { roomSetSourceTool } from './roomSetSource'
import { stageGetTool } from './stageGet'

/** What is on the stage: mics and sources on the console's inputs (AI Mixing's stage-tools). */
export const stageTools = [
  stageGetTool,
  roomListInputsTool,
  roomFindInputTool,
  roomSetMicTool,
  roomRemoveMicTool,
  roomSetSourceTool,
  roomRemoveSourceTool,
] as const
