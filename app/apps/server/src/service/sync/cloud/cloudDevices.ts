import { buildJoinUrl } from './buildJoinUrl'
import {
  type CloudIdentity,
  getCloudIdentity,
  updateCloudIdentity,
} from './cloudIdentityStore'
import { closeDeviceSessions } from './deviceSessions'
import { publishPcRoom } from './publishPcRoom'
import { serviceError, syncServiceRequest } from './syncServiceRequest'
import { getUserUuid } from '../../users/getUserUuid'
import { idByUuid } from '../records/idByUuid'
import { runSyncCycle } from '../runSyncCycle'

async function requireIdentity(): Promise<CloudIdentity> {
  const identity = await getCloudIdentity()
  if (!identity) throw new Error('not_connected')
  return identity
}

async function mintDevice(
  identity: CloudIdentity,
  userUuid: string,
  name: string,
) {
  return syncServiceRequest<{
    deviceId: string
    token: string
    /** The church's address its join link opens; absent from an older service. */
    slug?: string
  }>({ serviceUrl: identity.serviceUrl, identity }, 'POST', '/devices', {
    userId: userUuid,
    name,
  })
}

/** How often a device is asked for again while its user is on the way. */
const RETRY_MS = 300

type MintResponse = Awaited<ReturnType<typeof mintDevice>>

const unknownUser = (response: MintResponse) =>
  response.status === 400 && response.body.code === 'unknown_user'

/**
 * Mints the device once the service knows its user: a sync cycle sends
 * them, users and roles in its first request, so the device is asked for
 * again while the cycle runs (a first upload of the whole library takes a
 * while), and once more after it.
 */
async function mintOnceSynced(
  identity: CloudIdentity,
  userUuid: string,
  name: string,
): Promise<MintResponse> {
  let synced = false
  const cycle = runSyncCycle({ waitsItsTurn: true }).finally(() => {
    synced = true
  })
  while (!synced) {
    await Promise.race([cycle, Bun.sleep(RETRY_MS)])
    if (synced) break
    const response = await mintDevice(identity, userUuid, name)
    if (!unknownUser(response)) return response
  }
  await cycle
  return mintDevice(identity, userUuid, name)
}

/**
 * Mints a device token for one of this server's users, so a phone writes
 * with their permissions (the join link of T-168 carries it). A user the
 * service doesn't know yet (added a moment ago) is synced first.
 */
export async function addCloudDevice(input: {
  userId: number
  name: string
}): Promise<{
  deviceId: string
  token: string
  churchId: string
  readUrl: string
  joinUrl: string
}> {
  const identity = await requireIdentity()
  const userUuid = getUserUuid(input.userId)
  if (!userUuid) throw new Error('unknown_user')
  // The short link carries no room: the phone reads the PC's from the service.
  await publishPcRoom(identity)
  let response = await mintDevice(identity, userUuid, input.name)
  if (unknownUser(response)) {
    response = await mintOnceSynced(identity, userUuid, input.name)
  }
  if (response.status !== 201) throw serviceError(response)
  const { deviceId, token, slug = null } = response.body
  // Kept for the access link this device may become (accessLinkUrl).
  if (slug) await updateCloudIdentity({ churchAddress: slug })
  return {
    deviceId,
    token,
    churchId: identity.churchId,
    readUrl: identity.readUrl,
    joinUrl: buildJoinUrl({
      readUrl: identity.readUrl,
      token,
      serviceUrl: identity.serviceUrl,
      slug,
      churchId: identity.churchId,
      userId: input.userId,
    }),
  }
}

export interface CloudDevice {
  id: string
  name: string
  /** This server's user the device writes as (null: the server itself). */
  userId: number | null
  isServer: boolean
  /** Unix seconds. */
  createdAt: number
  revokedAt: number | null
  /** Unix seconds it last called the service (to ten minutes); null: not yet, or an older service. */
  lastSeenAt: number | null
  /** Unix seconds its token expires (a Church Hub admin's); null: never. */
  expiresAt: number | null
}

/** The church's devices on the sync service, newest first. */
export async function listCloudDevices(): Promise<CloudDevice[]> {
  const identity = await requireIdentity()
  const response = await syncServiceRequest<{
    devices: (Omit<CloudDevice, 'userId'> & { userId: string | null })[]
  }>({ serviceUrl: identity.serviceUrl, identity }, 'GET', '/devices')
  if (response.status !== 200) throw serviceError(response)
  return response.body.devices.map((device) => ({
    ...device,
    userId: device.userId === null ? null : idByUuid('users', device.userId),
    lastSeenAt: device.lastSeenAt ?? null,
    expiresAt: device.expiresAt ?? null,
  }))
}

/**
 * Revokes a device: the service refuses its writes and moves the church to
 * a new read path, which this server keeps at once.
 */
export async function revokeCloudDevice(
  deviceId: string,
): Promise<{ readUrl: string }> {
  const identity = await requireIdentity()
  const response = await syncServiceRequest<{ readUrl: string }>(
    { serviceUrl: identity.serviceUrl, identity },
    'DELETE',
    `/devices/${encodeURIComponent(deviceId)}`,
  )
  if (response.status !== 200) throw serviceError(response)
  closeDeviceSessions(deviceId)
  await updateCloudIdentity({ readUrl: response.body.readUrl, headEtag: null })
  return { readUrl: response.body.readUrl }
}
