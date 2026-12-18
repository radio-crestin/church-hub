import { appMapDecideTool } from './appMapDecide'
import { mapClearTool } from './mapClear'
import { mapHighlightTool } from './mapHighlight'
import { mapStatusTool } from './mapStatus'

/** Map mode: what an agent is about to touch, shown before it acts. */
export const mapTools = [
  mapHighlightTool,
  mapStatusTool,
  mapClearTool,
  appMapDecideTool,
] as const
