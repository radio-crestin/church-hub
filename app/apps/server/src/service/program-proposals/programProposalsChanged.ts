import {
  broadcastChatChanged,
  broadcastProgramProposalsChanged,
} from '../../websocket'

/**
 * Pages hear the program proposals changed and read them again, and the
 * chat, whose cards show each proposal's state.
 */
export function programProposalsChanged(): void {
  broadcastProgramProposalsChanged()
  broadcastChatChanged()
}
