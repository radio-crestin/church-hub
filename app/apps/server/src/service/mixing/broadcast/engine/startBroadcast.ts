import { existsSync } from 'node:fs'

import { broadcastDevice } from './broadcastDevice'
import { setBroadcastRun } from './broadcastRun'
import { callBroadcast } from './callBroadcast'
import { sendLiveState } from './sendLiveState'
import { getFfmpegPath } from '../../../livestream/stream-engine/ffmpeg/getFfmpegPath'
import { requireFfmpeg } from '../../../livestream/stream-engine/ffmpeg/requireFfmpeg'
import { engineSettings } from '../../hostfx/engine/engineSettings'
import { readHostFxSettings } from '../../hostfx/settings/readHostFxSettings'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { addBroadcastEvent } from '../events/broadcastEvents'
import { syncBroadcastMeters } from '../meters/syncBroadcastMeters'
import { ensureFeedPort } from '../output/ensureFeedPort'
import { syncObsFeeds } from '../output/obsFeedInputs'
import { readBroadcast } from '../store/readBroadcast'

/**
 * Starts the broadcast mix on the connected console's card (or sends the
 * setup again when it runs), then the live state it can't keep: which
 * channels the console has open, the OBS scene, the profile set by hand and
 * the leg on air. Rejects when it can't (no card, a source the card lacks).
 */
export async function startBroadcast(): Promise<void> {
  await ensureFeedPort()
  const { config, live } = readBroadcast()
  const device = await broadcastDevice()
  const settings = await engineSettings()
  const bufferFrames = readHostFxSettings().interface.bufferFrames
  // Only the relay's feed needs it; given anyway, so choosing the relay later needs no restart.
  const ffmpegPath =
    config.output.target === 'relay' ? requireFfmpeg() : getFfmpegPath()
  const started = await callBroadcast<{ latencyMs: number }>('start', {
    ...device,
    config,
    ...(existsSync(ffmpegPath) && { ffmpegPath }),
    ...(bufferFrames && { bufferFrames }),
    ...(settings.ortLibPath && { ortLibPath: settings.ortLibPath }),
    ...(settings.modelPath && { modelPath: settings.modelPath }),
  })
  setBroadcastRun({ running: true, deviceId: device.deviceId, problem: null })
  mixingLogger.info('Broadcast mix started', {
    deviceId: device.deviceId,
    latencyMs: started.latencyMs,
  })
  addBroadcastEvent({
    at: Date.now(),
    kind: 'start',
    message: `Started on ${device.deviceId}`,
  })
  await sendLiveState(live)
  void syncBroadcastMeters()
  void syncObsFeeds()
  emitMixingEvent({ type: 'broadcast' })
}
