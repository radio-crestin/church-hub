import {
  broadcastChatChanged,
  broadcastProposalsChanged,
} from '../../websocket'

/**
 * Pages hear the proposals changed and read them again (GET /api/proposals),
 * and the chat, whose cards show each proposal's state.
 */
export function proposalsChanged(): void {
  broadcastProposalsChanged()
  broadcastChatChanged()
}
