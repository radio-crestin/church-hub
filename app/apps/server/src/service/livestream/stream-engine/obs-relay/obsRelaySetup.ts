import { churchHubIngestOf } from './churchHubIngestOf'
import { isChurchHubService } from './isChurchHubService'
import { readObsPreviousService } from './obsPreviousService'
import { obsVersion } from './obsVersion'
import { obsConnection } from '../../obs/websocket-client'

export interface ObsRelaySetup {
  /** Church Hub talks to OBS (else OBS is set up by hand). */
  connected: boolean
  /** OBS's version, when connected. */
  obsVersion: string | null
  /** OBS is older than 28: it cannot stream to Church Hub. */
  obsTooOld: boolean
  /** OBS streams to Church Hub's ingest now: its address, port and key. */
  usesChurchHub: boolean
  /** OBS streams to a Church Hub ingest, even an outdated one. */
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
      obsVersion: null,
      obsTooOld: false,
      usesChurchHub: false,
      pointsToChurchHub: false,
      canRestore,
    }
  }
  const [current, version] = await Promise.all([
    obsConnection.getStreamServiceSettings(),
    obsVersion(),
  ])
  return {
    connected: true,
    obsVersion: version.version,
    obsTooOld: !version.supported,
    usesChurchHub: isChurchHubService(current),
    pointsToChurchHub: churchHubIngestOf(current) !== null,
    canRestore,
  }
}
