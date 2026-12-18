import type { ToolCaller } from '../mcp/types'

/**
 * A terminal runs a shell on this computer, so starting one, restarting it,
 * typing into it or opening a path it printed is an administrator's (a super
 * admin or this computer's own window) holding `mixing.terminals_run`; never
 * an agent's, and never a viewer's (CH-290's rule for what changes the computer).
 */
export function canRunShell(caller: ToolCaller): boolean {
  return (
    caller.kind === 'user' &&
    caller.admin &&
    caller.permissions.includes('mixing.terminals_run')
  )
}
