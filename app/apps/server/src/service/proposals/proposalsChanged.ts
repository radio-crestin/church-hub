import { broadcastProposalsChanged } from '../../websocket'

/** Pages hear the proposals changed and read them again (GET /api/proposals). */
export function proposalsChanged(): void {
  broadcastProposalsChanged()
}
