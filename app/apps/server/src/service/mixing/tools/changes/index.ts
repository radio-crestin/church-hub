import { oscDiffChangesTool } from './oscDiffChanges'
import { oscListSessionsTool } from './oscListSessions'
import { oscReadSessionTool } from './oscReadSession'

/** The change log's diffs and change sets as agent tools (osc_list_changes and osc_undo_change are with the console's). */
export const changesTools = [
  oscDiffChangesTool,
  oscListSessionsTool,
  oscReadSessionTool,
] as const
