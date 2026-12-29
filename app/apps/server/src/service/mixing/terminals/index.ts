export { canRunShell } from './access/canRunShell'
export { canWatch } from './access/canWatch'
export { reachesTerminals } from './access/reachesTerminals'
export { requireShellRunner } from './access/requireShellRunner'
export { requireWatcher } from './access/requireWatcher'
export type { TerminalCaller } from './access/TerminalCaller'
export { readTerminalSettings } from './access/terminalSettings'
export {
  canChangeTerminalSettings,
  upsertTerminalSettings,
} from './access/upsertTerminalSettings'
export { answerQuestion } from './answerQuestion'
export { ConversationSession } from './conversation/ConversationSession'
export { SESSION_MODES, type SessionMode } from './conversation/types'
export { saveDroppedFile } from './dropped-files/saveDroppedFile'
export { killAllTerminals } from './killAllTerminals'
export { killTerminal } from './killTerminal'
export { agentAvailability } from './launch/agentAvailability'
export { listTerminals } from './listTerminals'
export { noteAgentState } from './noteAgentState'
export { openPath } from './openPath'
export { restartTerminal } from './restartTerminal'
export { setSessionThinking } from './setSessionThinking'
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
export { switchSessionMode } from './switchSessionMode'
export { TerminalError } from './TerminalError'
export { terminalRegistry } from './terminalRegistry'
export * from './types'
