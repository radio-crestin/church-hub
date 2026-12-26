import { oscDiffChangesTool } from './oscDiffChanges'
import { oscListMarkersTool } from './oscListMarkers'
import { oscListSessionsTool } from './oscListSessions'
import { oscReadSessionTool } from './oscReadSession'

/** The change log's diffs, change sets and markers as agent tools (osc_list_changes and osc_undo_change are with the console's). */
export const changesTools = [
  oscDiffChangesTool,
  oscListSessionsTool,
  oscListMarkersTool,
  oscReadSessionTool,
] as const
