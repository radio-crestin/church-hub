import { ringoutListTool } from './ringoutList'
import { ringoutRunTool } from './ringoutRun'
import { ringoutStatusTool } from './ringoutStatus'
import { ringoutStopTool } from './ringoutStop'
import { ringoutUndoTool } from './ringoutUndo'

/** Ringing out a mic into a speaker mix (AI Mixing's ringout-tools, its ringout_* part): run, follow, stop, undo, list. */
export const ringoutTools = [
  ringoutRunTool,
  ringoutStatusTool,
  ringoutStopTool,
  ringoutUndoTool,
  ringoutListTool,
] as const
