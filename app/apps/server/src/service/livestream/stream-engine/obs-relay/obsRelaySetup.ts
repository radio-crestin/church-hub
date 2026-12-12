import { churchHubIngestPort } from './churchHubIngestPort'
import { isChurchHubService } from './isChurchHubService'
import { readObsPreviousService } from './obsPreviousService'
import { obsConnection } from '../../obs/websocket-client'
import { getIngestKey } from '../config/ingestKey'
import { getStreamSourceConfig } from '../config/streamSourceConfig'

export interface ObsRelaySetup {
  /** Church Hub talks to OBS (else OBS is set up by hand). */
  connected: boolean
  /** OBS streams to Church Hub's ingest now, with its port and key. */
  usesChurchHub: boolean
  /** OBS streams to a Church Hub ingest address, even an outdated one. */
  pointsToChurchHub: boolean
  /** Church Hub keeps OBS's earlier destination to give back. */
  canRestore: boolean
}

/** Where OBS's stream goes, as the Stream source page shows it. */
export async function obsRelaySetup(): Promise<ObsRelaySetup> {
  const canRestore = readObsPreviousService() !== null
  if (!obsConnection.isConnected()) {
    return {
      connected: false,
      usesChurchHub: false,
      pointsToChurchHub: false,
      canRestore,
    }
  }
  const current = await obsConnection.getStreamServiceSettings()
  const ingest = {
    port: getStreamSourceConfig().ingestPort,
    key: getIngestKey(),
  }
  return {
    connected: true,
    usesChurchHub: isChurchHubService(current, ingest),
    pointsToChurchHub: churchHubIngestPort(current) !== null,
    canRestore,
  }
}
