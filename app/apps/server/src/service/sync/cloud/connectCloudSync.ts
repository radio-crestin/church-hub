import { getCloudIdentity, saveCloudIdentity } from './cloudIdentityStore'
import { getInstallation } from './getInstallation'
import { getSyncServiceUrl } from './getSyncServiceUrl'
import { queueWholeLibrary } from './queueWholeLibrary'
import { serviceError, syncServiceRequest } from './syncServiceRequest'
import { runSyncCycle } from '../runSyncCycle'
import { upsertSyncConfig } from '../syncConfigStore'

interface Registration {
  churchId: string
  pathSecret: string
  readUrl: string
  deviceId: string
  serverToken: string
  ownerEmail: string | null
}

/**
 * Registers this server on the sync service, owned by the Google account
 * of `ownerTicket` (T-172) or as a guest church, keeps its identity, queues
 * the whole library for the first upload and makes cloud the sync
 * transport. Drive stays available as the backup option (D4).
 */
export async function connectCloudSync(
  serviceUrl: string = getSyncServiceUrl(),
  ownerTicket?: string,
): Promise<{ churchId: string; readUrl: string; ownerEmail: string | null }> {
  if (await getCloudIdentity()) throw new Error('already_connected')

  const response = await syncServiceRequest<Registration>(
    { serviceUrl },
    'POST',
    '/churches',
    { name: getInstallation()?.name, ...(ownerTicket && { ownerTicket }) },
  )
  if (response.status !== 201) throw serviceError(response)
  const { churchId, readUrl, deviceId, serverToken, ownerEmail } = response.body

  await saveCloudIdentity({
    serviceUrl,
    churchId,
    readUrl,
    deviceId,
    serverToken,
    ownerEmail: ownerEmail ?? null,
  })
  queueWholeLibrary()
  await upsertSyncConfig({
    transport: 'cloud',
    syncEnabled: true,
    lastError: null,
  })
  void runSyncCycle()
  return { churchId, readUrl, ownerEmail: ownerEmail ?? null }
}
