import type { BrowserServer, StartMessage } from '~/features/browser-server'
import { startLiveMesh } from '~/features/live-mesh'
import {
  startScreenHost,
  stopScreenHost,
} from '~/features/screen-links/service/screenHost'
import { captureError } from '~/utils/error-handler'
import { type ChurchBinding, markFoundingSent } from './churchBinding'

/** What a church's page does as it runs the church's server, and stops. */
export interface ServerRole {
  onLead: (server: BrowserServer) => void
  onStepDown: () => void
}

/**
 * What starts the church's server on this device: its binding. Null for a
 * device whose user the service never named yet (bound before T-175).
 */
export function churchStart(binding: ChurchBinding): StartMessage | null {
  const { deviceId, userId } = binding
  if (!deviceId || !userId) return null
  return {
    type: 'start',
    mode: 'church',
    church: {
      serviceUrl: binding.serviceUrl,
      churchId: binding.churchId,
      readUrl: binding.readUrl,
      token: binding.token,
      deviceId,
      userId,
      founded: binding.founded,
      account: binding.account,
    },
  }
}

/** The page that runs the church's server: in the church's mesh, hosting its screens. */
export function churchServerRole(binding: ChurchBinding): ServerRole {
  let leaveMesh: (() => Promise<void>) | null = null
  return {
    onLead: (server) => {
      // Founded and sent up: the next start is a member's like any other.
      if (binding.founded) markFoundingSent(binding.churchId)
      // Its slides and edits reach the church's devices online over WebRTC.
      leaveMesh = startLiveMesh(server, binding)
      // Other devices show its screens through it while the PC is off (T-214).
      startScreenHost(server, {
        relay: binding.relayUrl,
        churchId: binding.churchId,
        pcRoom: binding.pcSignalId,
      }).catch((error) =>
        captureError(error, { source: 'startup', component: 'screen-links' }),
      )
    },
    // A visible tab takes the server over: the mesh and the links go with it.
    onStepDown: () => {
      void leaveMesh?.()
      leaveMesh = null
      void stopScreenHost()
    },
  }
}
