import { existsSync } from 'node:fs'

import { broadcastRun, broadcastRuns, broadcastStarting } from './broadcastRun'
import { callBroadcast } from './callBroadcast'
import { sendLiveState } from './sendLiveState'
import { getFfmpegPath } from '../../../livestream/stream-engine/ffmpeg/getFfmpegPath'
import { requireFfmpeg } from '../../../livestream/stream-engine/ffmpeg/requireFfmpeg'
import { engineSettings } from '../../hostfx/engine/engineSettings'
import { readHostFxSettings } from '../../hostfx/settings/readHostFxSettings'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { engineConfig } from '../cards/engineConfig'
import { mixCards } from '../cards/mixCards'
import { addBroadcastEvent } from '../events/broadcastEvents'
import { syncBroadcastMeters } from '../meters/syncBroadcastMeters'
import { ensureFeedPort } from '../output/ensureFeedPort'
import { syncObsFeeds } from '../output/obsFeedInputs'
import { readBroadcast } from '../store/readBroadcast'

async function start(): Promise<void> {
  await ensureFeedPort()
  const { config, live } = readBroadcast()
  const cards = await mixCards(config, broadcastRun())
  const settings = await engineSettings()
  const bufferFrames = readHostFxSettings().interface.bufferFrames
  // Only the relay's feed needs it; given anyway, so choosing the relay later needs no restart.
  const ffmpegPath =
    config.output.target === 'relay' ? requireFfmpeg() : getFfmpegPath()
  const started = await callBroadcast<{ latencyMs: number }>('start', {
    ...cards.master,
    config: engineConfig(config, cards),
    ...(cards.others.length > 0 && { cards: cards.others }),
    ...(existsSync(ffmpegPath) && { ffmpegPath }),
    ...(bufferFrames && { bufferFrames }),
    ...(settings.ortLibPath && { ortLibPath: settings.ortLibPath }),
    ...(settings.modelPath && { modelPath: settings.modelPath }),
  })
  const { deviceId } = cards.master
  broadcastRuns({ deviceId, consoleDeviceId: cards.consoleDeviceId })
  mixingLogger.info('Broadcast mix started', {
    deviceId,
    others: cards.others,
    latencyMs: started.latencyMs,
  })
  addBroadcastEvent({
    at: Date.now(),
    kind: 'start',
    message: `Started on ${deviceId}`,
  })
  await sendLiveState(live)
  void syncBroadcastMeters()
  void syncObsFeeds()
}

/**
 * Starts the virtual mixer that plays on its sound cards (mixCards), then
 * sends the live state it can't keep: which channels the console has open,
 * the OBS scene, the profile set by hand and the leg on air. Rejects when it
 * can't (no card, a source the card lacks). `again`: one that stopped by
 * itself; until it plays, its status goes on saying why it stopped.
 */
export async function startBroadcast({ again = false } = {}): Promise<void> {
  broadcastStarting(!again)
  try {
    await start()
  } finally {
    broadcastStarting(false)
    emitMixingEvent({ type: 'broadcast' })
  }
}
