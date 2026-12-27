import { callBroadcast } from './callBroadcast'
import { getServiceMoment } from '../../../automations/mixer/serviceMoment'
import { sendConsoleStates } from '../follow/consoleFollow'
import type { BroadcastLive } from '../types'

/** What the engine can't keep across a start: the console's open channels, the OBS scene, the profile and leg chosen by hand. */
export async function sendLiveState(live: BroadcastLive): Promise<void> {
  await sendConsoleStates({ force: true })
  await callBroadcast('scene', { scene: getServiceMoment().obsScene })
  await callBroadcast('profile', { profile: live.manualProfile })
  await callBroadcast('onAir', { onAir: live.onAir })
}
