import type { ToolCaller } from '../../mcp/types'

/** Who asks about a terminal: a mixing caller, and whether they sit at this computer (a loopback request). */
export interface TerminalCaller extends ToolCaller {
  local: boolean
  /** Its sign-in may have been copied (RequestContext.openSignIn). */
  openSignIn?: true
}
