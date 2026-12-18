import { agentPaneLayoutTool } from './agentPaneLayout'
import { agentPaneSetLayoutTool } from './agentPaneSetLayout'

/** The agent pane's layout: read it, set it. */
export const agentPaneTools = [
  agentPaneLayoutTool,
  agentPaneSetLayoutTool,
] as const
