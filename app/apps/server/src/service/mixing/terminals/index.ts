export { canRunShell } from './canRunShell'
export { killAllTerminals } from './killAllTerminals'
export { killTerminal } from './killTerminal'
export { agentAvailability } from './launch/agentAvailability'
export { listTerminals } from './listTerminals'
export { openPath } from './openPath'
export { requireShellRunner } from './requireShellRunner'
export { restartTerminal } from './restartTerminal'
export { spawnTerminal } from './spawnTerminal'
export { startTerminals } from './startTerminals'
export {
  closeTerminalSocket,
  openTerminalSocket,
  socketSize,
  type TerminalSocketData,
  terminalSocketMessage,
} from './stream/terminalSocket'
export {
  issueTerminalTicket,
  redeemTerminalTicket,
} from './stream/terminalTickets'
export { TerminalError } from './TerminalError'
export { terminalRegistry } from './terminalRegistry'
export * from './types'
