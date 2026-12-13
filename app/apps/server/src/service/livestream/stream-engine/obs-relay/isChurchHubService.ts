import { churchHubIngestOf } from './churchHubIngestOf'
import { getExternalInterfaces } from '../../../network'
import type { OBSStreamService } from '../../types'
import { getIngestKey } from '../config/ingestKey'
import { getStreamSourceConfig } from '../config/streamSourceConfig'

const LOOPBACK = ['127.0.0.1', 'localhost', '::1']

const isThisComputer = (address: string) =>
  LOOPBACK.includes(address) ||
  getExternalInterfaces().some((i) => i.address === address)

/**
 * Whether OBS streams to Church Hub's ingest as it is now: this computer's
 * address, the port and the key.
 */
export function isChurchHubService(service: OBSStreamService): boolean {
  const current = churchHubIngestOf(service)
  return (
    current !== null &&
    isThisComputer(current.address) &&
    current.port === getStreamSourceConfig().ingestPort &&
    current.passphrase === getIngestKey()
  )
}
