import type { DeviceRecord, SyncStore } from './state/ChurchState'
import type { ChurchVersion } from './state/readChurch'
import { noteSeen } from './seen/noteSeen'
import { readSeen } from './seen/readSeen'
import { updateChurch } from './state/updateChurch'
import { SyncError } from './SyncError'
import type { SyncCaller } from './types'

/** 409 server_in_use when another installation holds the token. */
async function refuseOtherInstallation(
  store: SyncStore,
  churchId: string,
  server: DeviceRecord,
  installation: Installation,
  takeover: boolean
): Promise<void> {
  if (takeover || !server.installationId) return
  if (server.installationId === installation.id) return
  throw new SyncError(
    409,
    'server_in_use',
    'Another PC keeps this church server',
    {
      otherPc: {
        name: server.installationName ?? null,
        lastSeenAt: await readSeen(store, churchId, server),
      },
    }
  )
}

export interface Installation {
  id: string
  name: string | null
}

/**
 * Notes the caller as seen (noteSeen), and keeps the church server's
 * installation. The church server's token can sit on two PCs at once (a
 * local backup restored on another PC carries it). Each PC names its
 * installation; the service remembers which one holds the token, and
 * refuses the other with 409 `server_in_use` (who holds it, and when it was
 * last seen) until the user picks it (`takeover`). Without a name (an app
 * before T-172) nothing is checked. The state is written only when the
 * installation or its name changed. Returns the church as it is after.
 */
export async function checkInstallation(
  store: SyncStore,
  church: ChurchVersion,
  who: SyncCaller,
  installation: Installation | null,
  takeover = false
): Promise<ChurchVersion> {
  const churchId = church.state.id
  const server = who.isServer
    ? church.state.devices.find((device) => device.id === who.deviceId)
    : undefined
  if (server && installation) {
    await refuseOtherInstallation(store, churchId, server, installation, takeover)
  }
  await noteSeen(store, churchId, who.deviceId)
  if (!server || !installation) return church
  const kept =
    server.installationId === installation.id &&
    (server.installationName ?? null) === installation.name
  if (kept) return church

  const { state, etag } = await updateChurch(
    store,
    churchId,
    async (next) => {
      const device = next.devices.find((d) => d.id === who.deviceId)
      if (!device) return null
      await refuseOtherInstallation(store, churchId, device, installation, takeover)
      if (
        device.installationId === installation.id &&
        (device.installationName ?? null) === installation.name
      ) {
        return null
      }
      device.installationId = installation.id
      device.installationName = installation.name
      return { next, result: device.id }
    },
    church
  )
  return { state, etag }
}
