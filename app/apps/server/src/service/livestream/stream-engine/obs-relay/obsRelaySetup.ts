import { isChurchHubService } from './isChurchHubService'
import { readObsPreviousService } from './obsPreviousService'
import { obsConnection } from '../../obs/websocket-client'
import { getIngestKey } from '../config/ingestKey'

export interface ObsRelaySetup {
  /** Church Hub talks to OBS (else OBS is set up by hand). */
  connected: boolean
  /** OBS streams to Church Hub's ingest now. */
  usesChurchHub: boolean
  /** Church Hub keeps OBS's earlier destination to give back. */
  canRestore: boolean
}

/** Where OBS's stream goes, as the Stream source page shows it. */
export async function obsRelaySetup(): Promise<ObsRelaySetup> {
  const canRestore = readObsPreviousService() !== null
  if (!obsConnection.isConnected()) {
    return { connected: false, usesChurchHub: false, canRestore }
  }
  const current = await obsConnection.getStreamServiceSettings()
  return {
    connected: true,
    usesChurchHub: isChurchHubService(current, getIngestKey()),
    canRestore,
  }
}
